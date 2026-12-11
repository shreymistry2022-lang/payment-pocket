import { useRef, useState } from 'react';
import {
  Download,
  Upload,
  Lock,
  Trash2,
  Bell,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import { PaymentFrequency, UserSettings } from '../types/finance';
import { COLORWAY_PRESETS } from '../lib/theme';
import { SUPPORTED_CURRENCIES } from '../lib/currencies';
import {
  downloadTextFile,
  exportDatabaseToJSON,
  exportEncryptedBackup,
  parseAndValidateBackup,
  restoreDatabaseFromBackup,
} from '../lib/backup';
import { db } from '../db/db';
import { updateSettings } from '../hooks/useAppData';

interface SettingsPageProps {
  settings: UserSettings;
  onToggleSampleMode: (enable: boolean) => void;
}

export function SettingsPage({
  settings,
  onToggleSampleMode,
}: SettingsPageProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [backupPassphrase, setBackupPassphrase] = useState('');
  const [restorePassphrase, setRestorePassphrase] = useState('');
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const handleExportPlain = async () => {
    const json = await exportDatabaseToJSON();
    downloadTextFile(
      `payment-pocket-backup-${new Date().toISOString().slice(0, 10)}.json`,
      json
    );
    setStatusMsg('Plain JSON backup downloaded.');
    setErrorMsg('');
  };

  const handleExportEncrypted = async () => {
    if (backupPassphrase.length < 6) {
      setErrorMsg('Please enter a passphrase of at least 6 characters.');
      return;
    }
    const enc = await exportEncryptedBackup(backupPassphrase);
    downloadTextFile(
      `payment-pocket-encrypted-${new Date().toISOString().slice(0, 10)}.json`,
      enc
    );
    setBackupPassphrase('');
    setStatusMsg('AES-GCM encrypted backup downloaded (passphrase not stored).');
    setErrorMsg('');
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setStatusMsg('');
    try {
      const text = await file.text();
      const payload = await parseAndValidateBackup(text, restorePassphrase);
      await restoreDatabaseFromBackup(payload, restoreMode);
      setRestorePassphrase('');
      setStatusMsg(
        `Backup restored successfully (${restoreMode === 'replace' ? 'replaced existing data' : 'merged with existing data'}).`
      );
    } catch (err) {
      if (err instanceof Error && err.message === 'PASSPHRASE_REQUIRED') {
        setErrorMsg(
          'This backup is encrypted. Enter the decryption passphrase above and select the file again.'
        );
      } else {
        setErrorMsg(
          'Failed to restore backup. Please check the file format or passphrase.'
        );
      }
    } finally {
      e.target.value = '';
    }
  };

  const handleRequestBrowserNotifications = async () => {
    if (!('Notification' in window)) {
      setErrorMsg('Browser notifications are not supported in this browser.');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      await updateSettings({ browserNotificationsEnabled: true });
      setStatusMsg('Browser notifications enabled.');
    } else {
      await updateSettings({ browserNotificationsEnabled: false });
      setErrorMsg('Browser notification permission was not granted.');
    }
  };

  const handleClearAllData = async () => {
    await db.transaction(
      'rw',
      [
        db.households,
        db.members,
        db.loans,
        db.loanRateHistory,
        db.paymentRecords,
        db.extraPrincipalPayments,
        db.payoffScenarios,
        db.revolvingAccounts,
        db.revolvingPayments,
      ],
      async () => {
        await db.households.clear();
        await db.members.clear();
        await db.loans.clear();
        await db.loanRateHistory.clear();
        await db.paymentRecords.clear();
        await db.extraPrincipalPayments.clear();
        await db.payoffScenarios.clear();
        await db.revolvingAccounts.clear();
        await db.revolvingPayments.clear();
      }
    );
    await updateSettings({ sampleModeActive: false });
    setConfirmClear(false);
    setStatusMsg('All local loan and payment records cleared.');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-[var(--ink)]">
          Settings &amp; Personalization
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-soft)]">
          Customize your workspace, reminders, and local-first backups.
        </p>
      </div>

      {statusMsg && (
        <div className="rounded-[14px] bg-[var(--success-bg)] px-4 py-3 text-xs font-semibold text-[var(--success)]">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-[14px] bg-[var(--danger-bg)] px-4 py-3 text-xs font-semibold text-[var(--danger)]">
          {errorMsg}
        </div>
      )}

      {/* General Settings */}
      <section className="pp-card space-y-4 p-6">
        <h2 className="font-display text-lg font-bold text-[var(--ink)]">
          General Preferences
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
              Display Name
            </label>
            <input
              type="text"
              className="pp-input"
              value={settings.displayName}
              onChange={(e) => updateSettings({ displayName: e.target.value })}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
              Default Currency
            </label>
            <select
              className="pp-select"
              value={settings.currency}
              onChange={(e) => updateSettings({ currency: e.target.value })}
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol}) — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
              Date Format
            </label>
            <select
              className="pp-select"
              value={settings.dateFormat}
              onChange={(e) =>
                updateSettings({
                  dateFormat: e.target.value as UserSettings['dateFormat'],
                })
              }
            >
              <option value="MM/DD/YYYY">MM/DD/YYYY (US Default)</option>
              <option value="DD/MM/YYYY">DD/MM/YYYY</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
              First Day of Week
            </label>
            <select
              className="pp-select"
              value={settings.firstDayOfWeek}
              onChange={(e) =>
                updateSettings({
                  firstDayOfWeek: Number(e.target.value) as 0 | 1,
                })
              }
            >
              <option value={0}>Sunday</option>
              <option value={1}>Monday</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
              Default Payment Frequency
            </label>
            <select
              className="pp-select"
              value={settings.defaultPaymentFrequency}
              onChange={(e) =>
                updateSettings({
                  defaultPaymentFrequency: e.target.value as PaymentFrequency,
                })
              }
            >
              <option value="monthly">Monthly</option>
              <option value="biweekly">Biweekly</option>
              <option value="weekly">Weekly</option>
              <option value="quarterly">Quarterly</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
              Time Zone
            </label>
            <input
              type="text"
              className="pp-input"
              value={settings.timezone}
              onChange={(e) => updateSettings({ timezone: e.target.value })}
            />
          </div>
        </div>
      </section>

      {/* Appearance & Colorways */}
      <section className="pp-card space-y-4 p-6">
        <h2 className="font-display text-lg font-bold text-[var(--ink)]">
          Appearance &amp; Colorway
        </h2>

        <div className="flex flex-wrap gap-2">
          {(['light', 'dark', 'system'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => updateSettings({ themeMode: mode })}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize ${
                settings.themeMode === mode
                  ? 'bg-[var(--primary-strong)] text-white'
                  : 'border border-[var(--line)] bg-[var(--bg)] text-[var(--ink-soft)]'
              }`}
            >
              {mode} Mode
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-2">
          {COLORWAY_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => updateSettings({ colorway: preset.id })}
              className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                settings.colorway === preset.id
                  ? 'border-[var(--primary-strong)] bg-[var(--surface-alt)] text-[var(--ink)]'
                  : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)]'
              }`}
            >
              <span
                className="h-3.5 w-3.5 rounded-full"
                style={{ backgroundColor: preset.primaryStrong }}
              />
              {preset.label}
            </button>
          ))}
          <label className="flex cursor-pointer items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-soft)]">
            <input
              type="color"
              className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
              value={settings.customPrimaryColor || '#1e7e68'}
              onChange={(e) =>
                updateSettings({
                  colorway: 'custom',
                  customPrimaryColor: e.target.value,
                })
              }
            />
            Custom
          </label>
        </div>
      </section>

      {/* Reminders & Notifications */}
      <section className="pp-card space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[var(--primary-strong)]" />
            <h2 className="font-display text-lg font-bold text-[var(--ink)]">
              Reminders &amp; Notifications
            </h2>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
            <input
              type="checkbox"
              checked={settings.remindersEnabled}
              onChange={(e) =>
                updateSettings({ remindersEnabled: e.target.checked })
              }
            />
            Enable In-App Reminders
          </label>
        </div>

        <div className="flex flex-wrap gap-4 text-xs">
          {[
            { key: 'sevenDays' as const, label: '7 days before due' },
            { key: 'threeDays' as const, label: '3 days before due' },
            { key: 'oneDay' as const, label: 'Due tomorrow' },
            { key: 'dueToday' as const, label: 'Due today' },
            { key: 'overdue' as const, label: 'Overdue payments' },
          ].map((item) => (
            <label
              key={item.key}
              className="flex cursor-pointer items-center gap-2 font-medium text-[var(--ink)]"
            >
              <input
                type="checkbox"
                checked={settings.reminderDays[item.key]}
                onChange={(e) =>
                  updateSettings({
                    reminderDays: {
                      ...settings.reminderDays,
                      [item.key]: e.target.checked,
                    },
                  })
                }
              />
              {item.label}
            </label>
          ))}
        </div>

        <div className="border-t border-[var(--line)] pt-3">
          <button
            type="button"
            onClick={handleRequestBrowserNotifications}
            className="pp-btn pp-btn-outline pp-btn-sm"
          >
            {settings.browserNotificationsEnabled
              ? 'Browser Notifications Active'
              : 'Enable Browser Notifications'}
          </button>
          <p className="mt-1.5 text-[11px] text-[var(--ink-soft)]">
            Local browser notifications only. Payment Pocket does not send SMS
            or email alerts.
          </p>
        </div>
      </section>

      {/* Sample Mode */}
      <section className="pp-card flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--primary-strong)]" />
            <h2 className="font-display text-lg font-bold text-[var(--ink)]">
              Sample Household Mode
            </h2>
          </div>
          <p className="mt-1 text-xs text-[var(--ink-soft)]">
            Explore Payment Pocket with Alex&apos;s Family (Mortgage, Auto,
            Student &amp; Personal Loans). Isolated from your personal records.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onToggleSampleMode(!settings.sampleModeActive)}
          className={`pp-btn ${
            settings.sampleModeActive ? 'pp-btn-outline' : 'pp-btn-primary'
          }`}
        >
          {settings.sampleModeActive
            ? 'Exit Sample Mode'
            : 'Load Sample Household'}
        </button>
      </section>

      {/* Privacy, Backup & Restore */}
      <section className="pp-card space-y-5 p-6">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--primary-strong)]" />
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--ink)]">
              Privacy, Backup &amp; Restore
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--ink-soft)]">
              All financial records are stored locally in your browser&apos;s
              IndexedDB. Local-only data does not automatically synchronize
              between different devices, and local browser storage is not
              equivalent to encrypted cloud storage. Export regular backups to
              keep your data safe.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Export */}
          <div className="space-y-3 rounded-[16px] bg-[var(--bg)] p-4">
            <h3 className="text-xs font-bold uppercase text-[var(--ink-soft)]">
              Export Backup
            </h3>
            <button
              type="button"
              onClick={handleExportPlain}
              className="pp-btn pp-btn-outline w-full"
            >
              <Download className="h-4 w-4" />
              Download JSON Backup
            </button>
            <div className="space-y-2 border-t border-[var(--line)] pt-3">
              <label className="block text-[11px] font-semibold text-[var(--ink)]">
                Optional Passphrase for Encrypted Backup (AES-GCM)
              </label>
              <input
                type="password"
                className="pp-input"
                placeholder="Enter passphrase (min 6 chars)"
                value={backupPassphrase}
                onChange={(e) => setBackupPassphrase(e.target.value)}
              />
              <button
                type="button"
                onClick={handleExportEncrypted}
                className="pp-btn pp-btn-primary w-full"
              >
                <Lock className="h-4 w-4" />
                Download Encrypted Backup
              </button>
            </div>
          </div>

          {/* Import */}
          <div className="space-y-3 rounded-[16px] bg-[var(--bg)] p-4">
            <h3 className="text-xs font-bold uppercase text-[var(--ink-soft)]">
              Restore from Backup
            </h3>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--ink)]">
                Import Mode
              </label>
              <select
                className="pp-select"
                value={restoreMode}
                onChange={(e) =>
                  setRestoreMode(e.target.value as 'merge' | 'replace')
                }
              >
                <option value="merge">Merge with existing records</option>
                <option value="replace">Replace all existing records</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--ink)]">
                Decryption Passphrase (only if encrypted)
              </label>
              <input
                type="password"
                className="pp-input"
                placeholder="Leave blank for plain JSON"
                value={restorePassphrase}
                onChange={(e) => setRestorePassphrase(e.target.value)}
              />
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleFileImport}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="pp-btn pp-btn-outline w-full"
            >
              <Upload className="h-4 w-4" />
              Select Backup File to Restore
            </button>
          </div>
        </div>

        {/* Danger Zone */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-4">
          <div>
            <div className="text-xs font-bold text-[var(--danger)]">
              Clear All Application Data
            </div>
            <div className="text-[11px] text-[var(--ink-soft)]">
              Permanently erases all loans, members, and payment records from
              this device.
            </div>
          </div>
          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="pp-btn pp-btn-danger pp-btn-sm"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear All Data
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClearAllData}
                className="pp-btn pp-btn-danger pp-btn-sm"
              >
                Confirm Erase Everything
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="pp-btn pp-btn-ghost pp-btn-sm"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
