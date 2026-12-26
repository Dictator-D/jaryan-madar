import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Database,
  Globe,
  Languages,
  Loader2,
  PlugZap,
  Plus,
  Sparkles,
  Trash2,
  AlertCircle,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AIProviderType,
  AISettingsPublicDTO,
  AITestResultDTO,
  KvEntryDTO,
} from '@jaryan-madar/shared';
import { api, checkWorkerHealth, type WorkerHealthDTO } from '../api/client.ts';
import { useUIStore } from '../store/uiStore.ts';
import { DEFAULT_WORKER_URL, useSettingsStore } from '../store/settingsStore.ts';
import { useI18n } from '../i18n/index.ts';
import { playGlassTick } from '../utils/sound.ts';
import { TopHeader } from '../components/layout/TopHeader.tsx';
import { TactileButton } from '../components/common/TactileButton.tsx';

export function SettingsPage() {
  const { t, lang, toggleLanguage } = useI18n();
  const pushToast = useUIStore((s) => s.pushToast);
  const soundEnabled = useSettingsStore((s) => s.soundEnabled);
  const toggleSound = useSettingsStore((s) => s.toggleSound);
  const storedWorkerUrl = useSettingsStore((s) => s.workerUrl);

  const [aiSettings, setAiSettings] = useState<AISettingsPublicDTO | null>(null);
  const [workerUrl, setWorkerUrl] = useState(storedWorkerUrl || DEFAULT_WORKER_URL);
  const [workerHealth, setWorkerHealth] = useState<WorkerHealthDTO | null>(null);
  const [checkingWorker, setCheckingWorker] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [provider, setProvider] = useState<AIProviderType>('gemini');
  const [geminiModel, setGeminiModel] = useState('gemini-3.1-flash-lite');
  const [geminiCustomModel, setGeminiCustomModel] = useState('');
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [compatBaseUrl, setCompatBaseUrl] = useState('https://api.openai.com/v1');
  const [compatModel, setCompatModel] = useState('gpt-4o-mini');
  const [compatApiKey, setCompatApiKey] = useState('');
  const [savingAi, setSavingAi] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [testResult, setTestResult] = useState<AITestResultDTO | null>(null);

  const [kvEntries, setKvEntries] = useState<KvEntryDTO[]>([]);
  const [kvKey, setKvKey] = useState('');
  const [kvVal, setKvVal] = useState('');

  const verifyWorker = async (targetUrl?: string) => {
    setCheckingWorker(true);
    try {
      const h = await checkWorkerHealth(targetUrl);
      setWorkerHealth(h);
      return h;
    } finally {
      setCheckingWorker(false);
    }
  };

  const loadAll = async () => {
    try {
      const [sRes, kvRes] = await Promise.all([api.getAISettings(), api.listKv()]);
      setAiSettings(sRes.settings);
      setProvider(sRes.settings.provider);
      setGeminiModel(sRes.settings.geminiModel);
      setCompatBaseUrl(sRes.settings.compatBaseUrl);
      setCompatModel(sRes.settings.compatModel);
      setKvEntries(kvRes.entries);
      if ('workerHealth' in sRes && sRes.workerHealth) {
        setWorkerHealth(sRes.workerHealth);
      } else {
        void verifyWorker();
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to load settings');
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const effectiveGeminiModel = geminiCustomModel.trim() || geminiModel;

  const handleSaveAi = async () => {
    setSavingAi(true);
    try {
      const cleanWorkerUrl = (workerUrl.trim() || DEFAULT_WORKER_URL).replace(/\/+$/, '');
      setWorkerUrl(cleanWorkerUrl);
      const res = await api.updateAISettings({
        workerUrl: cleanWorkerUrl,
        provider,
        geminiModel: effectiveGeminiModel,
        ...(geminiApiKey.trim() ? { geminiApiKey: geminiApiKey.trim() } : {}),
        compatBaseUrl: compatBaseUrl.trim() || undefined,
        compatModel: compatModel.trim() || undefined,
        ...(compatApiKey.trim() ? { compatApiKey: compatApiKey.trim() } : {}),
      });
      setAiSettings(res.settings);
      const health = 'workerHealth' in res && res.workerHealth
        ? res.workerHealth
        : await verifyWorker(cleanWorkerUrl);
      setWorkerHealth(health);
      pushToast(
        health.ok ? 'success' : 'info',
        health.ok
          ? lang === 'fa'
            ? 'تنظیمات ذخیره شد و ارتباط با Worker تأیید گردید.'
            : 'Settings saved and Worker health verified.'
          : lang === 'fa'
            ? 'تنظیمات ذخیره شد، اما دسترسی به Worker برقرار نشد.'
            : 'Settings saved, but Worker could not be reached.'
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingAi(false);
    }
  };

  const handleClearKey = async (target: 'gemini' | 'compat') => {
    try {
      const res = await api.updateAISettings(
        target === 'gemini' ? { geminiApiKey: null } : { compatApiKey: null }
      );
      setAiSettings(res.settings);
      pushToast('info', t.common.delete);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleTestAi = async () => {
    setTestingAi(true);
    setTestResult(null);
    try {
      const cleanWorkerUrl = (workerUrl.trim() || DEFAULT_WORKER_URL).replace(/\/+$/, '');
      useSettingsStore.getState().setWorkerUrl(cleanWorkerUrl);
      const res = await api.testAIConnection({
        workerUrl: cleanWorkerUrl,
        provider,
        model: provider === 'gemini' ? effectiveGeminiModel : compatModel.trim(),
        apiKey:
          provider === 'gemini'
            ? geminiApiKey.trim() || undefined
            : compatApiKey.trim() || undefined,
        baseUrl: provider === 'openai_compatible' ? compatBaseUrl.trim() || undefined : undefined,
      });
      setTestResult(res.result);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Test failed');
    } finally {
      setTestingAi(false);
    }
  };

  const secretCmd =
    provider === 'gemini'
      ? 'cd worker && npx wrangler secret put GEMINI_API_KEY'
      : 'cd worker && npx wrangler secret put OPENAI_API_KEY';

  const handleCopyCmd = async () => {
    try {
      await navigator.clipboard.writeText(secretCmd);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleAddKv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kvKey.trim()) return;
    let parsed: unknown = kvVal;
    try {
      parsed = JSON.parse(kvVal);
    } catch {
      parsed = kvVal;
    }
    try {
      await api.setKv(kvKey.trim(), parsed);
      setKvKey('');
      setKvVal('');
      const kvRes = await api.listKv();
      setKvEntries(kvRes.entries);
      pushToast('success', t.common.saved);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleDeleteKv = async (key: string) => {
    try {
      await api.deleteKv(key);
      const kvRes = await api.listKv();
      setKvEntries(kvRes.entries);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Error');
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <TopHeader />
      <div className="flex-1 overflow-y-auto p-4 lg:p-6 pb-[96px] lg:pb-8">
        <div className="max-w-3xl mx-auto space-y-5">
          {/* Language Card */}
          <section className="rounded-[16px] bg-[#1A1D24] border border-[#262A35] p-5 flex items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-[10px] bg-[#4C7EF3]/14 text-[#4C7EF3] flex items-center justify-center shrink-0">
                <Languages size={18} strokeWidth={1.75} />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#F3F4F6]">
                  {t.settings.languageSection}
                </h2>
                <p className="text-xs text-[#9CA3AF] mt-0.5">{t.settings.languageDesc}</p>
              </div>
            </div>
            <TactileButton variant="secondary" onClick={toggleLanguage} className="shrink-0">
              {lang === 'fa' ? 'English (LTR)' : 'فارسی (RTL)'}
            </TactileButton>
          </section>

          {/* Sound Effects Card */}
          <section className="rounded-[16px] bg-[#1A1D24] border border-[#262A35] p-5 flex items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div
                className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: soundEnabled ? 'rgba(47,179,128,0.14)' : 'rgba(100,107,125,0.16)',
                  color: soundEnabled ? '#2FB380' : '#9CA3AF',
                }}
              >
                {soundEnabled ? (
                  <Volume2 size={18} strokeWidth={1.75} />
                ) : (
                  <VolumeX size={18} strokeWidth={1.75} />
                )}
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#F3F4F6]">
                  {t.settings.soundSection}
                </h2>
                <p className="text-xs text-[#9CA3AF] mt-0.5">{t.settings.soundDesc}</p>
              </div>
            </div>
            <TactileButton
              variant={soundEnabled ? 'primary' : 'secondary'}
              onClick={() => {
                const wasOff = !soundEnabled;
                toggleSound();
                if (wasOff) setTimeout(playGlassTick, 20);
              }}
              className="shrink-0"
            >
              {soundEnabled ? t.settings.soundOn : t.settings.soundOff}
            </TactileButton>
          </section>

          {/* Provider-Agnostic AI Configuration */}
          <section className="rounded-[16px] bg-[#1A1D24] border border-[#262A35] p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-[10px] bg-[#7C6FF0]/14 text-[#7C6FF0] flex items-center justify-center shrink-0">
                <Sparkles size={18} strokeWidth={1.75} />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#F3F4F6]">{t.settings.aiSection}</h2>
                <p className="text-xs text-[#9CA3AF] mt-0.5">{t.settings.aiDesc}</p>
              </div>
            </div>

            {/* Cloudflare Worker URL & Live Health Badge */}
            <div className="p-3.5 rounded-[12px] bg-[#111318] border border-[#262A35] space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="flex items-center gap-1.5 text-xs font-medium text-[#F3F4F6]">
                  <Globe size={14} strokeWidth={1.75} className="text-[#E85D3F]" />
                  <span>{t.settings.workerUrlLabel}</span>
                </label>
                {checkingWorker ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#222630] border border-[#3A4052] text-[10px] text-[#9CA3AF]">
                    <Loader2 size={10} className="animate-spin" />
                    ...
                  </span>
                ) : workerHealth?.ok ? (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                      workerHealth.hasApiKey
                        ? 'bg-[#2FB380]/14 border-[#2FB380]/35 text-[#2FB380]'
                        : 'bg-[#D99B26]/14 border-[#D99B26]/35 text-[#D99B26]'
                    }`}
                  >
                    <CheckCircle2 size={11} strokeWidth={2} />
                    {workerHealth.hasApiKey ? t.settings.workerKeyReady : t.settings.workerKeyMissing}
                  </span>
                ) : workerHealth ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E05252]/14 border border-[#E05252]/35 text-[#E05252] text-[10px] font-medium">
                    <AlertCircle size={11} strokeWidth={2} />
                    {t.settings.workerUnreachable}
                  </span>
                ) : null}
              </div>

              <input
                type="url"
                dir="ltr"
                value={workerUrl}
                onChange={(e) => setWorkerUrl(e.target.value)}
                placeholder={DEFAULT_WORKER_URL}
                className="w-full h-10 px-3 rounded-[10px] bg-[#0C0D10] border border-[#262A35] focus:border-[#3A4052] text-xs font-mono-ltr text-[#F3F4F6]"
              />
              <p className="text-[11px] text-[#646B7D]">{t.settings.workerUrlDesc}</p>

              {workerHealth?.ok && !workerHealth.hasApiKey && (
                <div className="pt-1 space-y-1.5">
                  <p className="text-[11px] text-[#9CA3AF]">{t.settings.workerSecretHint}</p>
                  <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[8px] bg-[#0C0D10] border border-[#262A35]">
                    <code dir="ltr" className="text-[11px] font-mono-ltr text-[#D99B26] truncate">
                      {secretCmd}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyCmd()}
                      className="p-1 rounded-[6px] text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#222630] shrink-0"
                      aria-label="Copy command"
                    >
                      {copiedCmd ? (
                        <Check size={13} className="text-[#2FB380]" />
                      ) : (
                        <Copy size={13} />
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Provider Selector */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[12px] bg-[#0C0D10] border border-[#262A35]">
              <button
                type="button"
                onClick={() => {
                  setProvider('gemini');
                  setTestResult(null);
                }}
                className={`h-9 rounded-[9px] text-xs font-medium transition-colors ${
                  provider === 'gemini'
                    ? 'bg-[#222630] border border-[#3A4052] text-[#F3F4F6]'
                    : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                }`}
              >
                {t.settings.providerGemini}
              </button>
              <button
                type="button"
                onClick={() => {
                  setProvider('openai_compatible');
                  setTestResult(null);
                }}
                className={`h-9 rounded-[9px] text-xs font-medium transition-colors ${
                  provider === 'openai_compatible'
                    ? 'bg-[#222630] border border-[#3A4052] text-[#F3F4F6]'
                    : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                }`}
              >
                {t.settings.providerCompat}
              </button>
            </div>

            {provider === 'gemini' ? (
              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#9CA3AF]">
                    {t.settings.apiKeyLabel}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="password"
                      dir="ltr"
                      value={geminiApiKey}
                      onChange={(e) => setGeminiApiKey(e.target.value)}
                      placeholder={
                        aiSettings?.geminiKeyConfigured
                          ? aiSettings.geminiKeyMask || '••••••••••••'
                          : 'AIza...'
                      }
                      className="flex-1 h-10 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6]"
                    />
                    {aiSettings?.geminiKeySource === 'vault' && (
                      <TactileButton
                        variant="ghost"
                        size="icon"
                        onClick={() => void handleClearKey('gemini')}
                        title={t.settings.clearKey}
                      >
                        <Trash2 size={15} strokeWidth={1.75} />
                      </TactileButton>
                    )}
                  </div>
                  <p className="text-[11px] text-[#646B7D]">
                    {aiSettings?.geminiKeySource === 'vault'
                      ? t.settings.apiKeyConfiguredVault
                      : aiSettings?.geminiKeySource === 'env'
                        ? t.settings.apiKeyConfiguredEnv
                        : t.settings.apiKeyNotConfigured}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#9CA3AF]">
                      {t.settings.geminiModelLabel}
                    </label>
                    <select
                      dir="ltr"
                      value={geminiModel}
                      onChange={(e) => setGeminiModel(e.target.value)}
                      className="w-full h-10 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6]"
                    >
                      {(aiSettings?.availableGeminiModels || ['gemini-3.1-flash-lite']).map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#9CA3AF]">
                      {t.settings.customModelLabel}
                    </label>
                    <input
                      dir="ltr"
                      value={geminiCustomModel}
                      onChange={(e) => setGeminiCustomModel(e.target.value)}
                      placeholder="gemini-3.1-flash-lite"
                      className="w-full h-10 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6]"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#9CA3AF]">
                    {t.settings.baseUrlLabel}
                  </label>
                  <input
                    dir="ltr"
                    value={compatBaseUrl}
                    onChange={(e) => setCompatBaseUrl(e.target.value)}
                    placeholder="https://api.example.com/v1"
                    className="w-full h-10 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#9CA3AF]">
                    {t.settings.compatModelLabel}
                  </label>
                  <input
                    dir="ltr"
                    value={compatModel}
                    onChange={(e) => setCompatModel(e.target.value)}
                    placeholder="model-id"
                    className="w-full h-10 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#9CA3AF]">
                    {t.settings.apiKeyLabel}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="password"
                      dir="ltr"
                      value={compatApiKey}
                      onChange={(e) => setCompatApiKey(e.target.value)}
                      placeholder={
                        aiSettings?.compatKeyConfigured
                          ? aiSettings.compatKeyMask || '••••••••••••'
                          : 'sk-...'
                      }
                      className="flex-1 h-10 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6]"
                    />
                    {aiSettings?.compatKeySource === 'vault' && (
                      <TactileButton
                        variant="ghost"
                        size="icon"
                        onClick={() => void handleClearKey('compat')}
                        title={t.settings.clearKey}
                      >
                        <Trash2 size={15} strokeWidth={1.75} />
                      </TactileButton>
                    )}
                  </div>
                  <p className="text-[11px] text-[#646B7D]">
                    {aiSettings?.compatKeySource === 'vault'
                      ? t.settings.apiKeyConfiguredVault
                      : aiSettings?.compatKeySource === 'env'
                        ? t.settings.apiKeyConfiguredEnv
                        : t.settings.apiKeyNotConfigured}
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-center gap-2.5 flex-wrap pt-1">
              <TactileButton variant="primary" disabled={savingAi} onClick={() => void handleSaveAi()}>
                {savingAi && <Loader2 size={15} className="animate-spin" />}
                {t.settings.saveAi}
              </TactileButton>
              <TactileButton variant="secondary" disabled={testingAi} onClick={() => void handleTestAi()}>
                {testingAi ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <PlugZap size={15} strokeWidth={1.75} />
                )}
                {testingAi ? t.settings.testingAi : t.settings.testAi}
              </TactileButton>
            </div>

            {testResult && (
              <div
                className={`p-3 rounded-[12px] border text-xs flex items-start gap-2.5 ${
                  testResult.ok
                    ? 'bg-[#2FB380]/12 border-[#2FB380]/35 text-[#2FB380]'
                    : 'bg-[#E05252]/12 border-[#E05252]/35 text-[#E05252]'
                }`}
              >
                {testResult.ok ? (
                  <CheckCircle2 size={16} strokeWidth={1.75} className="shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle size={16} strokeWidth={1.75} className="shrink-0 mt-0.5" />
                )}
                <span className="leading-relaxed">
                  {lang === 'fa' ? testResult.messageFa : testResult.messageEn}
                </span>
              </div>
            )}
          </section>

          {/* Persistent SQLite KV Explorer */}
          <section className="rounded-[16px] bg-[#1A1D24] border border-[#262A35] p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-[10px] bg-[#2FA37C]/14 text-[#2FA37C] flex items-center justify-center shrink-0">
                <Database size={18} strokeWidth={1.75} />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#F3F4F6]">{t.settings.kvSection}</h2>
                <p className="text-xs text-[#9CA3AF] mt-0.5">{t.settings.kvDesc}</p>
              </div>
            </div>

            <form onSubmit={(e) => void handleAddKv(e)} className="flex flex-col sm:flex-row gap-2">
              <input
                dir="ltr"
                value={kvKey}
                onChange={(e) => setKvKey(e.target.value)}
                placeholder="key_name"
                className="sm:w-[38%] h-10 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6]"
              />
              <input
                dir="ltr"
                value={kvVal}
                onChange={(e) => setKvVal(e.target.value)}
                placeholder='value or {"count": 1}'
                className="flex-1 h-10 px-3 rounded-[10px] bg-[#111318] border border-[#262A35] text-xs font-mono-ltr text-[#F3F4F6]"
              />
              <TactileButton type="submit" variant="secondary" className="shrink-0">
                <Plus size={15} strokeWidth={1.75} />
                {t.settings.kvAddKey}
              </TactileButton>
            </form>

            <div className="space-y-2">
              {kvEntries.map((entry) => (
                <div
                  key={entry.key}
                  className="p-3 rounded-[10px] bg-[#0C0D10] border border-[#262A35] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                    <code className="text-xs font-semibold text-[#2FA37C] shrink-0">
                      {entry.key}
                    </code>
                    <code className="text-xs text-[#9CA3AF] truncate">
                      {JSON.stringify(entry.value)}
                    </code>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteKv(entry.key)}
                    className="p-1.5 text-[#646B7D] hover:text-[#E05252] shrink-0"
                  >
                    <Trash2 size={14} strokeWidth={1.75} />
                  </button>
                </div>
              ))}
              {kvEntries.length === 0 && (
                <div className="text-xs text-[#646B7D] text-center py-6">{t.settings.kvEmpty}</div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
