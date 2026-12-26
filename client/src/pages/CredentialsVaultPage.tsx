import { useEffect, useState } from 'react';
import { KeyRound, Lock, Plus, Trash2 } from 'lucide-react';
import type { CredentialDTO, CredentialType } from '@jaryan-madar/shared';
import { api } from '../api/client.ts';
import { useCanvasStore } from '../store/canvasStore.ts';
import { useUIStore } from '../store/uiStore.ts';
import { useI18n } from '../i18n/index.ts';
import { TopHeader } from '../components/layout/TopHeader.tsx';
import { TactileButton } from '../components/common/TactileButton.tsx';
import { ConfirmDialog } from '../components/common/ConfirmDialog.tsx';

const CRED_TYPES: CredentialType[] = [
  'bearer_token',
  'api_key',
  'basic_auth',
  'telegram_bot',
  'github_token',
  'discord_bot',
  'smtp',
  'ai_key',
  'google_oauth',
  'custom',
];

export function CredentialsVaultPage() {
  const [list, setList] = useState<CredentialDTO[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<CredentialType>('bearer_token');
  const [token, setToken] = useState('');
  const [headerName, setHeaderName] = useState('X-API-Key');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [host, setHost] = useState('');
  const [port, setPort] = useState('587');
  const [baseUrl, setBaseUrl] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CredentialDTO | null>(null);

  const setStoreCredentials = useCanvasStore((s) => s.setCredentials);
  const pushToast = useUIStore((s) => s.pushToast);
  const { t, lang } = useI18n();

  const refresh = async () => {
    try {
      const res = await api.listCredentials();
      setList(res.credentials);
      setStoreCredentials(res.credentials);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error');
    }
  };

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const metadata: Record<string, string> = {};
    const secret: Record<string, string> = {};

    if (type === 'api_key') {
      metadata.headerName = headerName || 'X-API-Key';
      secret.apiKey = token;
    } else if (type === 'basic_auth') {
      metadata.username = username;
      secret.password = password;
    } else if (type === 'smtp') {
      metadata.host = host;
      metadata.port = port || '587';
      metadata.username = username;
      secret.password = password;
    } else if (type === 'telegram_bot' || type === 'discord_bot') {
      secret.botToken = token;
    } else if (type === 'ai_key') {
      if (baseUrl.trim()) metadata.baseUrl = baseUrl.trim();
      secret.apiKey = token;
    } else {
      secret.token = token;
    }

    try {
      await api.createCredential({ name: name.trim(), type, metadata, secret });
      setName('');
      setToken('');
      setPassword('');
      setUsername('');
      setHost('');
      setBaseUrl('');
      setShowForm(false);
      await refresh();
      pushToast('success', t.common.saved);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to save credential');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.deleteCredential(deleteTarget.id);
      setDeleteTarget(null);
      await refresh();
      pushToast('success', t.common.delete);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error');
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <TopHeader />
      <div className="flex-1 overflow-y-auto p-4 lg:p-6 pb-[96px] lg:pb-8">
        <div className="max-w-4xl mx-auto space-y-5">
          <div className="rounded-[16px] bg-[#13151A] border border-[#262A35] p-4 lg:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-[12px] bg-[#2FB380]/14 text-[#2FB380] flex items-center justify-center shrink-0">
                <Lock size={19} strokeWidth={1.75} />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-[#F3F4F6]">{t.credentials.title}</h2>
                <p className="text-xs text-[#9CA3AF] leading-relaxed">{t.credentials.subtitle}</p>
              </div>
            </div>
            <TactileButton
              variant="primary"
              className="shrink-0 min-h-[44px]"
              onClick={() => setShowForm((v) => !v)}
            >
              <Plus size={16} strokeWidth={2} />
              <span>{t.credentials.addNew}</span>
            </TactileButton>
          </div>

          {showForm && (
            <form
              onSubmit={(e) => void handleSave(e)}
              className="rounded-[16px] bg-[#1A1D24] border border-[#262A35] p-5 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#9CA3AF]">
                    {t.credentials.nameLabel}
                  </label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="My Telegram Bot"
                    className="w-full h-10 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] text-sm text-[#F3F4F6]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#9CA3AF]">
                    {t.credentials.typeLabel}
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as CredentialType)}
                    className="w-full h-10 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] text-sm text-[#F3F4F6]"
                  >
                    {CRED_TYPES.map((ct) => (
                      <option key={ct} value={ct}>
                        {t.credentials.types[ct]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {type === 'api_key' && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#9CA3AF]">
                    {t.credentials.fields.headerName}
                  </label>
                  <input
                    dir="ltr"
                    value={headerName}
                    onChange={(e) => setHeaderName(e.target.value)}
                    className="w-full h-10 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6]"
                  />
                </div>
              )}

              {type === 'smtp' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#9CA3AF]">
                      {t.credentials.fields.host}
                    </label>
                    <input
                      dir="ltr"
                      value={host}
                      onChange={(e) => setHost(e.target.value)}
                      placeholder="smtp.example.com"
                      className="w-full h-10 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#9CA3AF]">
                      {t.credentials.fields.port}
                    </label>
                    <input
                      dir="ltr"
                      value={port}
                      onChange={(e) => setPort(e.target.value)}
                      className="w-full h-10 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6]"
                    />
                  </div>
                </div>
              )}

              {(type === 'basic_auth' || type === 'smtp') ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#9CA3AF]">
                      {t.credentials.fields.username}
                    </label>
                    <input
                      dir="ltr"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full h-10 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#9CA3AF]">
                      {t.credentials.fields.password}
                    </label>
                    <input
                      type="password"
                      dir="ltr"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full h-10 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6]"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {type === 'ai_key' && (
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-[#9CA3AF]">
                        {t.credentials.fields.baseUrl}
                      </label>
                      <input
                        dir="ltr"
                        value={baseUrl}
                        onChange={(e) => setBaseUrl(e.target.value)}
                        placeholder="https://api.example.com/v1"
                        className="w-full h-10 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6]"
                      />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#9CA3AF]">
                      {t.credentials.fields.token}
                    </label>
                    <input
                      required
                      type="password"
                      dir="ltr"
                      value={token}
                      onChange={(e) => setToken(e.target.value)}
                      placeholder="••••••••••••••••"
                      className="w-full h-10 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6]"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <TactileButton type="button" variant="secondary" onClick={() => setShowForm(false)}>
                  {t.common.cancel}
                </TactileButton>
                <TactileButton type="submit" variant="primary">
                  {t.common.save}
                </TactileButton>
              </div>
            </form>
          )}

          {/* Credentials List */}
          <div className="space-y-2.5">
            {list.map((cred) => (
              <div
                key={cred.id}
                className="rounded-[14px] bg-[#1A1D24] border border-[#262A35] p-4 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-[10px] bg-[#7C6FF0]/14 text-[#7C6FF0] flex items-center justify-center shrink-0">
                    <KeyRound size={17} strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#F3F4F6] truncate">
                      {cred.name}
                    </div>
                    <div className="text-[11px] text-[#9CA3AF] flex items-center gap-2 flex-wrap mt-0.5">
                      <span>{t.credentials.types[cred.type]}</span>
                      <span className="text-[#2FB380] font-medium">
                        {t.credentials.secretSaved}
                      </span>
                      <span className="text-[#646B7D] tabular-nums">
                        {new Date(cred.updatedAt).toLocaleDateString(
                          lang === 'fa' ? 'fa-IR' : 'en-US'
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                <TactileButton
                  variant="ghost"
                  size="icon"
                  onClick={() => setDeleteTarget(cred)}
                  className="hover:text-[#E05252] shrink-0"
                  aria-label={t.common.delete}
                >
                  <Trash2 size={16} strokeWidth={1.75} />
                </TactileButton>
              </div>
            ))}
            {list.length === 0 && (
              <div className="rounded-[16px] bg-[#13151A] border border-[#262A35] py-12 text-center text-sm text-[#646B7D]">
                {t.credentials.empty}
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t.common.delete}
        description={t.credentials.deleteConfirm}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
