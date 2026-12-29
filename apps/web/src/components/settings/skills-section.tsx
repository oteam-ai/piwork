'use client';

import { useEffect, useRef, useState } from 'react';
import type { SkillSummary } from '@oteam/shared';
import { Loader2, Sparkles, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { notifySkillsUpdated } from '@/lib/skill-events';
import { useI18n } from '@/i18n';

export function SkillsIcon({ className }: { className?: string }) {
  return <Sparkles className={className} />;
}

/** Administrator skill library: install zip packages for the whole team. */
export function SkillsSection() {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [skills, setSkills] = useState<SkillSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [installing, setInstalling] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function reload(): Promise<void> {
    const list = await api.skills('all');
    setSkills(Array.isArray(list) ? list : []);
  }

  useEffect(() => {
    let cancelled = false;
    api
      .skills('all')
      .then((list) => {
        if (!cancelled) setSkills(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (!cancelled) setError(t('settings.skills.loadFailed'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [t]);

  async function install(file: File): Promise<void> {
    setInstalling(true);
    setError('');
    try {
      const preview = await api.parseSkillPackage(file);
      await api.createSkillWithPackage(
        {
          name: preview.name,
          slug: preview.slug,
          description: preview.description,
          instructions: preview.instructions,
          tags: [],
          visibility: 'team',
        },
        file,
      );
      await reload();
      notifySkillsUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('settings.skills.installFailed'));
    } finally {
      setInstalling(false);
    }
  }

  async function remove(id: string): Promise<void> {
    setPendingId(id);
    setError('');
    try {
      await api.deleteSkill(id);
      await reload();
      notifySkillsUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('settings.skills.deleteFailed'));
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-base font-normal">{t('settings.skills')}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{t('settings.skills.hint')}</p>
      </div>

      <div>
        <input
          ref={inputRef}
          type="file"
          accept=".zip,application/zip"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void install(file);
          }}
        />
        <Button
          type="button"
          disabled={installing}
          onClick={() => inputRef.current?.click()}
        >
          {installing ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
          {installing ? t('settings.skills.installing') : t('settings.skills.upload')}
        </Button>
      </div>

      {error !== '' ? <p className="text-sm text-destructive">{error}</p> : null}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          {t('settings.skills.loading')}
        </div>
      ) : skills.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('settings.skills.empty')}</p>
      ) : (
        <ul className="divide-y rounded-2xl border">
          {skills.map((skill) => (
            <li key={skill.id} className="flex items-center gap-3 px-4 py-3">
              <Sparkles className="size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{skill.name}</p>
                <p className="truncate text-xs text-muted-foreground">{skill.slug}</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={pendingId === skill.id}
                aria-label={t('settings.skills.delete')}
                title={t('settings.skills.delete')}
                onClick={() => void remove(skill.id)}
              >
                {pendingId === skill.id ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Trash2 className="size-4" />
                )}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
