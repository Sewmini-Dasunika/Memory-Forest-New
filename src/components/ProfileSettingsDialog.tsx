import { useEffect, useState, type FormEvent } from 'react';
import type { UserProfile } from '@/types/memory';
import type { TreeVisualPreferences } from '@/lib/treeVisualPreferences';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export interface ProfileSettingsUpdate {
  name: string;
  birthdate: string;
  preferences: TreeVisualPreferences;
}

interface ProfileSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: UserProfile;
  email: string;
  createdAt: string;
  preferences: TreeVisualPreferences;
  onSave: (update: ProfileSettingsUpdate) => Promise<boolean>;
  onPasswordReset: () => Promise<void>;
  onLogout: () => Promise<void>;
}

const fieldClass = 'mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground';

export function ProfileSettingsDialog({
  open,
  onOpenChange,
  profile,
  email,
  createdAt,
  preferences,
  onSave,
  onPasswordReset,
  onLogout,
}: ProfileSettingsDialogProps) {
  const [name, setName] = useState(profile.name);
  const [birthdate, setBirthdate] = useState(profile.birthdate);
  const [lightingMode, setLightingMode] = useState(preferences.lightingMode);
  const [season, setSeason] = useState(preferences.season);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(profile.name);
    setBirthdate(profile.birthdate);
    setLightingMode(preferences.lightingMode);
    setSeason(preferences.season);
  }, [open, preferences, profile]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || !name.trim() || !birthdate) return;
    setSaving(true);
    try {
      const succeeded = await onSave({
        name: name.trim(),
        birthdate,
        preferences: { lightingMode, season },
      });
      if (succeeded) onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Profile settings</DialogTitle>
          <DialogDescription>Update your profile and personal tree preferences.</DialogDescription>
        </DialogHeader>

        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-5">
          <section className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm text-foreground">
              Name
              <input
                autoComplete="name"
                required
                maxLength={100}
                value={name}
                onChange={(event) => setName(event.target.value)}
                className={fieldClass}
              />
            </label>
            <label className="text-sm text-foreground">
              Birthdate
              <input
                type="date"
                required
                max={new Date().toISOString().slice(0, 10)}
                value={birthdate}
                onChange={(event) => setBirthdate(event.target.value)}
                className={fieldClass}
              />
            </label>
          </section>

          <section className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm text-foreground">
              Tree lighting
              <select
                value={lightingMode}
                onChange={(event) => {
                  if (event.target.value === 'day' || event.target.value === 'night' || event.target.value === 'auto') {
                    setLightingMode(event.target.value);
                  }
                }}
                className={fieldClass}
              >
                <option value="day">Day</option>
                <option value="night">Night</option>
                <option value="auto">Automatic</option>
              </select>
            </label>
            <label className="text-sm text-foreground">
              Tree season
              <select
                value={season}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === 'Natural' || value === 'Spring' || value === 'Summer' || value === 'Autumn' || value === 'Winter') {
                    setSeason(value);
                  }
                }}
                className={fieldClass}
              >
                <option value="Natural">Natural</option>
                <option value="Spring">Spring</option>
                <option value="Summer">Summer</option>
                <option value="Autumn">Autumn</option>
                <option value="Winter">Winter</option>
              </select>
            </label>
          </section>
          <p className="text-xs text-muted-foreground">Tree preferences are stored locally on this device.</p>

          <section className="rounded-lg border border-border bg-muted/30 p-3">
            <h3 className="text-sm font-medium text-foreground">Account information</h3>
            <dl className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Email</dt>
                <dd className="break-all text-foreground">{email || 'Unavailable'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Account created</dt>
                <dd className="text-foreground">
                  {createdAt ? new Date(createdAt).toLocaleDateString() : 'Unavailable'}
                </dd>
              </div>
            </dl>
          </section>

          <DialogFooter className="flex-wrap gap-2 sm:justify-between">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void onPasswordReset()}
                className="rounded-md border border-border px-3 py-2 text-sm text-foreground hover:bg-muted"
              >
                Send password reset
              </button>
              <button
                type="button"
                onClick={() => void onLogout()}
                className="rounded-md border border-destructive/40 px-3 py-2 text-sm text-destructive hover:bg-destructive/10"
              >
                Log out
              </button>
            </div>
            <button type="submit" disabled={saving} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60">
              {saving ? 'Saving…' : 'Save profile'}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
