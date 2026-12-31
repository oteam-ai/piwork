import { Injectable } from '@nestjs/common';
import * as net from 'node:net';
import * as tls from 'node:tls';
import { randomBytes } from 'node:crypto';
import { hostname } from 'node:os';
import type { SmtpConfig } from '@oteam/shared';
import { SystemConfigService } from './system-config.service';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

const SMTP_TIMEOUT_MS = 15_000;

function encodeHeader(value: string): string {
  const cleaned = value.replace(/[\r\n]+/g, ' ').trim();
  if (/^[\x20-\x7E]*$/.test(cleaned) && cleaned.length <= 900) return cleaned;
  return `=?UTF-8?B?${Buffer.from(cleaned, 'utf8').toString('base64')}?=`;
}

function cleanAddress(value: string): string {
  return value.replace(/[\r\n<>]/g, '').trim();
}

function base64Lines(value: string): string {
  const encoded = Buffer.from(value, 'utf8').toString('base64');
  return encoded.match(/.{1,76}/g)?.join('\r\n') ?? '';
}

function dotStuff(message: string): string {
  const normalized = message.replace(/\r?\n/g, '\r\n');
  const withTerminator = normalized.endsWith('\r\n')
    ? normalized
    : `${normalized}\r\n`;
  return withTerminator
    .split('\r\n')
    .map((line) => (line.startsWith('.') ? `.${line}` : line))
    .join('\r\n');
}

class SmtpClient {
  private socket: net.Socket | tls.TLSSocket | null = null;
  private buffer = '';
  private responseLines: string[] = [];
  private queue: string[] = [];
  private waiters: {
    resolve: (value: string) => void;
    reject: (error: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }[] = [];
  private failure: Error | null = null;
  private closing = false;

  constructor(
    private readonly config: SmtpConfig,
    private readonly ehloName: string,
    private readonly rejectUnauthorized: boolean,
  ) {}

  async send(message: MailMessage): Promise<void> {
    try {
      await this.connect();
      let greeting = await this.waitForResponse(SMTP_TIMEOUT_MS);
      this.expect('greeting', greeting, [220]);

      let ehlo = await this.command('EHLO', `EHLO ${this.ehloName}`, [250]);
      const implicitTls = this.config.secure;
      if (!implicitTls && /STARTTLS/i.test(ehlo)) {
        await this.command('STARTTLS', 'STARTTLS', [220]);
        await this.upgradeTls();
        ehlo = await this.command('EHLO', `EHLO ${this.ehloName}`, [250]);
      }

      if (this.config.username || this.config.password) {
        await this.authenticate(ehlo);
      }

      const from = cleanAddress(this.config.fromEmail);
      const to = cleanAddress(message.to);
      if (!from || !to) {
        throw new Error('SMTP sender or recipient address is missing');
      }
      await this.command('MAIL FROM', `MAIL FROM:<${from}>`, [250]);
      await this.command('RCPT TO', `RCPT TO:<${to}>`, [250, 251]);
      await this.command('DATA', 'DATA', [354]);

      const raw = this.buildMessage(from, to, message.subject, message.text);
      this.socket?.write(`${dotStuff(raw)}.\r\n`);
      const accepted = await this.waitForResponse(SMTP_TIMEOUT_MS);
      this.expect('DATA body', accepted, [250]);

      this.closing = true;
      this.socket?.write('QUIT\r\n');
      this.socket?.end();
    } finally {
      this.close();
    }
  }

  private buildMessage(
    from: string,
    to: string,
    subject: string,
    text: string,
  ): string {
    const domain = from.split('@')[1] || 'localhost';
    const fromHeader = this.config.fromName.trim()
      ? `${encodeHeader(this.config.fromName)} <${from}>`
      : `<${from}>`;
    const headers = [
      `From: ${fromHeader}`,
      `To: <${to}>`,
      `Subject: ${encodeHeader(subject)}`,
      `Date: ${new Date().toUTCString()}`,
      `Message-ID: <${randomBytes(12).toString('hex')}@${domain}>`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
    ];
    return `${headers.join('\r\n')}\r\n\r\n${base64Lines(text)}\r\n`;
  }

  private async connect(): Promise<void> {
    const { host, port, secure } = this.config;
    const socket = secure
      ? tls.connect({
          host,
          port,
          servername: host,
          rejectUnauthorized: this.rejectUnauthorized,
        })
      : net.connect({ host, port });
    this.socket = socket;
    this.attach(socket);

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error('SMTP connection timed out'));
      }, SMTP_TIMEOUT_MS);
      const onReady = () => {
        cleanup();
        resolve();
      };
      const onError = (err: Error) => {
        cleanup();
        reject(err);
      };
      const cleanup = () => {
        clearTimeout(timer);
        socket.removeListener(secure ? 'secureConnect' : 'connect', onReady);
        socket.removeListener('error', onError);
      };
      socket.once(secure ? 'secureConnect' : 'connect', onReady);
      socket.once('error', onError);
    });
    socket.setTimeout(SMTP_TIMEOUT_MS, () => {
      socket.destroy(new Error('SMTP connection timed out'));
    });
  }

  private async upgradeTls(): Promise<void> {
    const plain = this.socket;
    if (!plain) throw new Error('SMTP connection is not open');
    plain.removeListener('data', this.handleData);
    plain.removeListener('error', this.handleError);
    plain.removeListener('close', this.handleClose);
    plain.setTimeout(0);
    this.buffer = '';
    this.responseLines = [];

    const secureSocket = tls.connect({
      socket: plain,
      servername: this.config.host,
      rejectUnauthorized: this.rejectUnauthorized,
    });
    this.socket = secureSocket;
    this.attach(secureSocket);

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error('SMTP STARTTLS handshake timed out'));
      }, SMTP_TIMEOUT_MS);
      const onReady = () => {
        cleanup();
        resolve();
      };
      const onError = (err: Error) => {
        cleanup();
        reject(err);
      };
      const cleanup = () => {
        clearTimeout(timer);
        secureSocket.removeListener('secureConnect', onReady);
        secureSocket.removeListener('error', onError);
      };
      secureSocket.once('secureConnect', onReady);
      secureSocket.once('error', onError);
    });
  }

  private attach(socket: net.Socket | tls.TLSSocket): void {
    socket.on('data', this.handleData);
    socket.on('error', this.handleError);
    socket.on('close', this.handleClose);
  }

  private readonly handleData = (chunk: Buffer): void => {
    this.buffer += chunk.toString('utf8');
    let newline = this.buffer.indexOf('\n');
    while (newline >= 0) {
      let line = this.buffer.slice(0, newline);
      this.buffer = this.buffer.slice(newline + 1);
      if (line.endsWith('\r')) line = line.slice(0, -1);
      this.responseLines.push(line);
      newline = this.buffer.indexOf('\n');
      if (/^\d{3} /.test(line) || !/^\d{3}-/.test(line)) {
        const response = this.responseLines.join('\n');
        this.responseLines = [];
        const waiter = this.waiters.shift();
        if (waiter) {
          clearTimeout(waiter.timer);
          waiter.resolve(response);
        } else {
          this.queue.push(response);
        }
      }
    }
  };

  private readonly handleError = (err: Error): void => {
    this.fail(err);
  };

  private readonly handleClose = (): void => {
    if (!this.closing) {
      this.fail(new Error('SMTP connection closed unexpectedly'));
    }
  };

  private fail(err: Error): void {
    if (this.failure) return;
    this.failure = err;
    for (const waiter of this.waiters.splice(0)) {
      clearTimeout(waiter.timer);
      waiter.reject(err);
    }
  }

  private waitForResponse(timeoutMs: number): Promise<string> {
    if (this.queue.length > 0) {
      return Promise.resolve(this.queue.shift() as string);
    }
    if (this.failure) return Promise.reject(this.failure);
    return new Promise((resolve, reject) => {
      const waiter = {
        resolve,
        reject,
        timer: setTimeout(() => {
          const index = this.waiters.indexOf(waiter);
          if (index >= 0) this.waiters.splice(index, 1);
          reject(new Error('SMTP response timed out'));
        }, timeoutMs),
      };
      this.waiters.push(waiter);
    });
  }

  private expect(label: string, response: string, codes: number[]): void {
    const code = Number(response.slice(0, 3));
    if (!codes.includes(code)) {
      const lastLine = response.split('\n').pop() ?? response;
      throw new Error(`SMTP ${label} failed (${code || '?'}): ${lastLine}`);
    }
  }

  private async command(
    label: string,
    line: string,
    expected: number[],
  ): Promise<string> {
    if (!this.socket) throw new Error('SMTP connection is not open');
    this.socket.write(`${line}\r\n`);
    const response = await this.waitForResponse(SMTP_TIMEOUT_MS);
    this.expect(label, response, expected);
    return response;
  }

  private async authenticate(ehlo: string): Promise<void> {
    const username = this.config.username;
    const password = this.config.password;
    const supportsPlain = /AUTH[^\n]*\bPLAIN\b/i.test(ehlo);
    const supportsLogin = /AUTH[^\n]*\bLOGIN\b/i.test(ehlo);
    if (supportsPlain && !supportsLogin) {
      const token = Buffer.from(`\0${username}\0${password}`, 'utf8').toString(
        'base64',
      );
      await this.command('AUTH PLAIN', `AUTH PLAIN ${token}`, [235]);
      return;
    }
    await this.command('AUTH LOGIN', 'AUTH LOGIN', [334]);
    const userResponse = await this.command(
      'AUTH LOGIN username',
      Buffer.from(username, 'utf8').toString('base64'),
      [334, 235],
    );
    if (Number(userResponse.slice(0, 3)) === 235) return;
    await this.command(
      'AUTH LOGIN password',
      Buffer.from(password, 'utf8').toString('base64'),
      [235],
    );
  }

  private close(): void {
    this.closing = true;
    const socket = this.socket;
    this.socket = null;
    if (socket && !socket.destroyed) {
      socket.removeListener('data', this.handleData);
      socket.removeListener('error', this.handleError);
      socket.removeListener('close', this.handleClose);
      socket.end();
      socket.destroy();
    }
  }
}

@Injectable()
export class MailService {
  constructor(private readonly settings: SystemConfigService) {}

  isConfigured(): boolean {
    const config = this.settings.smtp();
    return Boolean(config.host.trim() && config.fromEmail.trim());
  }

  async send(message: MailMessage): Promise<void> {
    const config = this.settings.smtp();
    if (!config.host.trim() || !config.fromEmail.trim()) {
      throw new Error('SMTP is not configured');
    }
    const rejectUnauthorized =
      process.env.SMTP_TLS_REJECT_UNAUTHORIZED !== '0';
    const client = new SmtpClient(
      config,
      hostname() || 'localhost',
      rejectUnauthorized,
    );
    await client.send(message);
  }
}
