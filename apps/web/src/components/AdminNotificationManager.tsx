import { useRef, useState } from 'react';
import {
  CheckCircle2,
  FileAudio,
  FileText,
  Play,
  Save,
  Send,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  MAX_ADMIN_AUDIO_BYTES,
  READY_INDONESIAN_TEMPLATES,
  TEMPLATE_DYNAMIC_VARS,
  generateAudioVariationsFromBase,
  playAudioDataUrl,
  renderNotificationTemplate,
  stopCustomAudioPlayback,
  type AdminNotificationAudioItem,
  type AdminNotificationSystemConfig,
  type AdminSoundMode,
  type AdminTemplateSlot,
} from '../lib/adminNotificationConfig';

interface AdminNotificationManagerProps {
  config: AdminNotificationSystemConfig;
  onChangeConfig: (next: AdminNotificationSystemConfig) => void;
  onSaveConfig: (next: AdminNotificationSystemConfig) => Promise<void>;
  onApplyTemplateToBroadcast: (title: string, body: string, slot: AdminTemplateSlot) => void;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
}

const SLOT_TABS: Array<{ id: AdminTemplateSlot; label: string }> = [
  { id: 'pagi', label: 'Pagi' },
  { id: 'siang', label: 'Siang' },
  { id: 'sore', label: 'Sore' },
  { id: 'broadcast', label: 'Broadcast / Info' },
];

const SOUND_MODE_OPTIONS: Array<{ id: AdminSoundMode; label: string; desc: string }> = [
  {
    id: 'custom_audio',
    label: 'Suara Unggahan Admin',
    desc: 'Memutar file audio .mp3 / .wav (ElevenLabs) yang dipilih sebagai suara aktif.',
  },
  {
    id: 'tts',
    label: 'Baca Suara (TTS)',
    desc: 'Membacakan teks notifikasi otomatis dengan suara bahasa Indonesia tanpa bunyi ting.',
  },
  {
    id: 'standard',
    label: 'Suara Standar',
    desc: 'Menggunakan nada notifikasi standar perangkat user.',
  },
];

function formatKb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function AdminNotificationManager({
  config,
  onChangeConfig,
  onSaveConfig,
  onApplyTemplateToBroadcast,
  onError,
  onSuccess,
}: AdminNotificationManagerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [audioLabel, setAudioLabel] = useState('');
  const [pendingAudio, setPendingAudio] = useState<{
    fileName: string;
    mimeType: string;
    dataUrl: string;
    sizeBytes: number;
  } | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [activeSlot, setActiveSlot] = useState<AdminTemplateSlot>('pagi');
  const [saving, setSaving] = useState(false);

  const activeTemplate = config.templates[activeSlot] ?? READY_INDONESIAN_TEMPLATES[activeSlot];

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    const isAudio =
      file.type.startsWith('audio/') || lower.endsWith('.mp3') || lower.endsWith('.wav');
    if (!isAudio) {
      onError('Format file tidak didukung. Unggah file audio .mp3 atau .wav.');
      return;
    }

    if (file.size > MAX_ADMIN_AUDIO_BYTES) {
      onError('Ukuran file audio maksimal 2 MB agar ringan disinkronkan ke perangkat user.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result.startsWith('data:audio/')) {
        onError('Gagal membaca file audio. Pastikan file .mp3 atau .wav valid.');
        return;
      }
      setPendingAudio({
        fileName: file.name,
        mimeType: file.type || (lower.endsWith('.wav') ? 'audio/wav' : 'audio/mpeg'),
        dataUrl: result,
        sizeBytes: file.size,
      });
      if (!audioLabel.trim()) {
        setAudioLabel(file.name.replace(/\.(mp3|wav)$/i, ''));
      }
    };
    reader.onerror = () => {
      onError('Gagal membaca file audio yang dipilih.');
    };
    reader.readAsDataURL(file);
  };

  const handlePreviewPlay = async (id: string, dataUrl: string, playbackRate = 1.0) => {
    if (playingId === id) {
      stopCustomAudioPlayback();
      setPlayingId(null);
      return;
    }
    setPlayingId(id);
    const ok = await playAudioDataUrl(dataUrl, 1.0, playbackRate);
    if (!ok) {
      setPlayingId(null);
      onError('Browser gagal memutar pratinjau audio.');
    }
  };

  const handleStopAudio = () => {
    stopCustomAudioPlayback();
    setPlayingId(null);
  };

  const handleGenerateVariationsFromPending = async () => {
    if (!pendingAudio) {
      onError('Pilih file audio .mp3 atau .wav terlebih dahulu.');
      return;
    }
    const generated = generateAudioVariationsFromBase({
      label: audioLabel.trim() || pendingAudio.fileName.replace(/\.(mp3|wav)$/i, ''),
      fileName: pendingAudio.fileName,
      mimeType: pendingAudio.mimeType,
      dataUrl: pendingAudio.dataUrl,
      sizeBytes: pendingAudio.sizeBytes,
    });
    const nextConfig: AdminNotificationSystemConfig = {
      ...config,
      activeSoundMode: 'custom_audio',
      activeAudioId: generated.items[0].id,
      audios: [...generated.items, ...config.audios],
      slotAudioMap: generated.slotMap,
    };
    onChangeConfig(nextConfig);
    setPendingAudio(null);
    setAudioLabel('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    await onSaveConfig(nextConfig);
    onSuccess('4 variasi suara (Original, Pagi, Siang, Sore) berhasil di-generate & dipetakan!');
  };

  const handleGenerateVariationsFromExisting = async (source: AdminNotificationAudioItem) => {
    const baseLabel = source.label.replace(/\s*-\s*(Original|Pagi Ceria|Siang Cepat|Sore Lembut)$/i, '');
    const generated = generateAudioVariationsFromBase({
      label: baseLabel,
      fileName: source.fileName,
      mimeType: source.mimeType,
      dataUrl: source.dataUrl,
      sizeBytes: source.sizeBytes,
    });
    const nextConfig: AdminNotificationSystemConfig = {
      ...config,
      activeSoundMode: 'custom_audio',
      activeAudioId: generated.items[0].id,
      audios: [...generated.items, ...config.audios],
      slotAudioMap: generated.slotMap,
    };
    onChangeConfig(nextConfig);
    await onSaveConfig(nextConfig);
    onSuccess(`4 variasi suara dari "${baseLabel}" berhasil dibuat & dipetakan ke semua slot!`);
  };

  const handleSlotAudioChange = (slot: AdminTemplateSlot, audioId: string) => {
    onChangeConfig({
      ...config,
      slotAudioMap: {
        ...config.slotAudioMap,
        [slot]: audioId || null,
      },
    });
  };

  const handleAddUploadedAudio = async () => {
    if (!pendingAudio) {
      onError('Pilih file audio .mp3 atau .wav terlebih dahulu.');
      return;
    }
    const cleanLabel = audioLabel.trim() || pendingAudio.fileName;
    const newItem: AdminNotificationAudioItem = {
      id: `aud-${Date.now()}`,
      label: cleanLabel,
      fileName: pendingAudio.fileName,
      mimeType: pendingAudio.mimeType,
      dataUrl: pendingAudio.dataUrl,
      sizeBytes: pendingAudio.sizeBytes,
      uploadedAt: new Date().toISOString().slice(0, 10),
    };

    const nextConfig: AdminNotificationSystemConfig = {
      ...config,
      activeSoundMode: 'custom_audio',
      activeAudioId: newItem.id,
      audios: [newItem, ...config.audios],
    };

    onChangeConfig(nextConfig);
    setPendingAudio(null);
    setAudioLabel('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    await onSaveConfig(nextConfig);
  };

  const handleDeleteAudio = async (id: string) => {
    handleStopAudio();
    const remaining = config.audios.filter((a) => a.id !== id);
    const nextActiveId =
      config.activeAudioId === id ? remaining[0]?.id ?? null : config.activeAudioId;
    const nextMode: AdminSoundMode =
      config.activeSoundMode === 'custom_audio' && !nextActiveId ? 'tts' : config.activeSoundMode;
    const nextConfig: AdminNotificationSystemConfig = {
      ...config,
      audios: remaining,
      activeAudioId: nextActiveId,
      activeSoundMode: nextMode,
    };
    onChangeConfig(nextConfig);
    await onSaveConfig(nextConfig);
  };

  const handleSelectActiveAudio = async (id: string) => {
    const nextConfig: AdminNotificationSystemConfig = {
      ...config,
      activeSoundMode: 'custom_audio',
      activeAudioId: id,
    };
    onChangeConfig(nextConfig);
    await onSaveConfig(nextConfig);
  };

  const handleTemplateFieldChange = (field: 'title' | 'body', value: string) => {
    onChangeConfig({
      ...config,
      templates: {
        ...config.templates,
        [activeSlot]: {
          ...activeTemplate,
          [field]: value,
        },
      },
    });
  };

  const handleInsertVar = (token: string) => {
    const separator = activeTemplate.body.endsWith(' ') || !activeTemplate.body ? '' : ' ';
    handleTemplateFieldChange('body', `${activeTemplate.body}${separator}${token}`);
  };

  const handleFillIndonesianPreset = () => {
    const preset = READY_INDONESIAN_TEMPLATES[activeSlot];
    onChangeConfig({
      ...config,
      templates: {
        ...config.templates,
        [activeSlot]: { ...preset },
      },
    });
    onSuccess(`Template siap pakai slot ${activeSlot.toUpperCase()} dimuat.`);
  };

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      await onSaveConfig(config);
    } finally {
      setSaving(false);
    }
  };

  const sampleRenderedBody = renderNotificationTemplate(activeTemplate.body, {
    nama: 'Nadia',
    pengeluaran_hari_ini: 'Rp 45.000',
    sisa_saldo: 'Rp 3.200.000',
    piutang: 'Rp 150.000',
    waktu: activeSlot === 'broadcast' ? 'hari ini' : activeSlot,
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Panel 1: Kelola & Upload Suara Notifikasi */}
      <div className="bg-white rounded-3xl p-5 border-2 border-[#1E3A5F] shadow-[0_4px_0_#1E3A5F] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-2xl bg-[#B8E0F6] border-2 border-[#1E3A5F] flex items-center justify-center text-[#1E3A5F]">
              <Volume2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-[#1E3A5F]">
                Suara Notifikasi (Upload Audio)
              </h3>
              <p className="text-[11px] text-[#1E3A5F]/70">
                Unggah audio .mp3 / .wav (ElevenLabs) atau pilih mode TTS / standar
              </p>
            </div>
          </div>
        </div>

        {/* Pilihan Mode Suara Aktif */}
        <div className="space-y-2">
          <p className="text-[11px] font-extrabold text-[#1E3A5F]">Mode Suara Aktif Sistem</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {SOUND_MODE_OPTIONS.map((opt) => {
              const selected = config.activeSoundMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeConfig({ ...config, activeSoundMode: opt.id })}
                  className={`p-2.5 rounded-2xl border-2 border-[#1E3A5F] text-left transition ${
                    selected
                      ? opt.id === 'custom_audio'
                        ? 'bg-[#FFB7D5] shadow-[0_2px_0_#1E3A5F]'
                        : opt.id === 'tts'
                          ? 'bg-[#B8E0F6] shadow-[0_2px_0_#1E3A5F]'
                          : 'bg-[#FFF9E6] shadow-[0_2px_0_#1E3A5F]'
                      : 'bg-white'
                  }`}
                >
                  <p className="text-[11px] font-extrabold text-[#1E3A5F]">{opt.label}</p>
                  <p className="text-[10px] text-[#1E3A5F]/75 mt-0.5 leading-snug">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Form Upload File Audio */}
        <div className="rounded-2xl border-2 border-[#1E3A5F] bg-[#FFF9E6] p-3.5 space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#1E3A5F]">
            <Upload className="w-4 h-4" />
            <span>Unggah File Suara Baru (.mp3 / .wav)</span>
          </div>

          <input
            type="text"
            placeholder="Nama / Label Suara (misal: ElevenLabs - Sapaan Pagi)"
            value={audioLabel}
            onChange={(e) => setAudioLabel(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl bg-white border-2 border-[#1E3A5F] text-xs font-semibold text-[#1E3A5F] focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".mp3,.wav,audio/mpeg,audio/wav"
              onChange={handleFileSelected}
              className="block w-full text-xs text-[#1E3A5F] file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-2 file:border-[#1E3A5F] file:text-xs file:font-extrabold file:bg-[#B8E0F6] file:text-[#1E3A5F] hover:file:bg-[#FFB7D5]"
            />
          </div>

          {pendingAudio && (
            <div className="rounded-xl bg-white border-2 border-[#1E3A5F] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-extrabold text-[#1E3A5F] truncate flex items-center gap-1.5">
                  <FileAudio className="w-4 h-4 shrink-0" />
                  {pendingAudio.fileName}
                </span>
                <span className="text-[10px] font-bold text-[#1E3A5F]/70 shrink-0">
                  {formatKb(pendingAudio.sizeBytes)}
                </span>
              </div>

              <audio controls src={pendingAudio.dataUrl} className="w-full h-9" />

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handlePreviewPlay('pending', pendingAudio.dataUrl, 1.0)}
                  className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#B8E0F6] border-2 border-[#1E3A5F] text-xs font-extrabold text-[#1E3A5F]"
                >
                  {playingId === 'pending' ? (
                    <>
                      <Square className="w-3.5 h-3.5" />
                      Hentikan
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      Putar Pratinjau
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleAddUploadedAudio}
                  className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#FFB7D5] border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] text-xs font-extrabold text-[#1E3A5F]"
                >
                  <Save className="w-3.5 h-3.5" />
                  Simpan 1 Suara
                </button>
              </div>

              <button
                type="button"
                onClick={handleGenerateVariationsFromPending}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#FFF9E6] border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] text-xs font-extrabold text-[#1E3A5F]"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Generate 4 Variasi (Pagi, Siang, Sore, Broadcast)
              </button>
            </div>
          )}
        </div>

        {/* Daftar Audio Tersimpan */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-extrabold text-[#1E3A5F]">
              Daftar Audio Tersimpan ({config.audios.length})
            </p>
            {playingId && (
              <button
                type="button"
                onClick={handleStopAudio}
                className="text-[10px] font-extrabold text-[#1E3A5F] underline"
              >
                Hentikan Audio
              </button>
            )}
          </div>

          {config.audios.length === 0 ? (
            <div className="p-3 rounded-2xl bg-[#EBF5FF] border-2 border-[#1E3A5F] text-[11px] font-semibold text-[#1E3A5F]/80 text-center">
              Belum ada file suara unggahan. Unggah file .mp3 atau .wav di atas.
            </div>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {config.audios.map((aud) => {
                const isActive =
                  config.activeSoundMode === 'custom_audio' && config.activeAudioId === aud.id;
                return (
                  <div
                    key={aud.id}
                    className={`p-2.5 rounded-2xl border-2 border-[#1E3A5F] flex items-center justify-between gap-2 ${
                      isActive ? 'bg-[#FFF0F6]' : 'bg-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#1E3A5F] truncate">{aud.label}</p>
                      <p className="text-[10px] text-[#1E3A5F]/70 truncate">
                        {aud.fileName} - {formatKb(aud.sizeBytes)} -{' '}
                        {aud.presetTag || `${(aud.playbackRate ?? 1.0).toFixed(2)}x`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handlePreviewPlay(aud.id, aud.dataUrl, aud.playbackRate ?? 1.0)
                        }
                        className="p-1.5 rounded-xl bg-[#B8E0F6] border-2 border-[#1E3A5F] text-[#1E3A5F]"
                        title="Putar pratinjau"
                      >
                        {playingId === aud.id ? (
                          <Square className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleGenerateVariationsFromExisting(aud)}
                        className="p-1.5 rounded-xl bg-[#FFF9E6] border-2 border-[#1E3A5F] text-[#1E3A5F]"
                        title="Generate 4 variasi dari suara ini"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectActiveAudio(aud.id)}
                        className={`px-2.5 py-1.5 rounded-xl border-2 border-[#1E3A5F] text-[10px] font-extrabold ${
                          isActive ? 'bg-[#FFB7D5] text-[#1E3A5F]' : 'bg-[#FFF9E6] text-[#1E3A5F]'
                        }`}
                      >
                        {isActive ? 'Aktif' : 'Pilih'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAudio(aud.id)}
                        className="p-1.5 rounded-xl bg-white border-2 border-[#1E3A5F] text-[#1E3A5F]"
                        title="Hapus suara"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Pemetaan Suara per Slot (Pagi, Siang, Sore, Broadcast) */}
        {config.audios.length > 0 && (
          <div className="rounded-2xl border-2 border-[#1E3A5F] bg-[#EBF5FF] p-3 space-y-2">
            <p className="text-[11px] font-extrabold text-[#1E3A5F]">
              Pemetaan Variasi Suara per Slot Notifikasi
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SLOT_TABS.map((slot) => {
                const selectedId = config.slotAudioMap?.[slot.id] ?? config.activeAudioId ?? '';
                const selectedAudio = config.audios.find((a) => a.id === selectedId);
                return (
                  <div
                    key={slot.id}
                    className="p-2 rounded-xl bg-white border border-[#1E3A5F] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-extrabold text-[#1E3A5F]">
                        {slot.label}
                      </span>
                      {selectedAudio && (
                        <button
                          type="button"
                          onClick={() =>
                            handlePreviewPlay(
                              `slot-${slot.id}`,
                              selectedAudio.dataUrl,
                              selectedAudio.playbackRate ?? 1.0,
                            )
                          }
                          className="p-1 rounded-lg bg-[#FFF9E6] border border-[#1E3A5F] text-[#1E3A5F]"
                          title={`Putar suara slot ${slot.label}`}
                        >
                          {playingId === `slot-${slot.id}` ? (
                            <Square className="w-3 h-3" />
                          ) : (
                            <Play className="w-3 h-3" />
                          )}
                        </button>
                      )}
                    </div>
                    <select
                      value={selectedId}
                      onChange={(e) => handleSlotAudioChange(slot.id, e.target.value)}
                      className="w-full px-2 py-1 rounded-lg bg-[#FFF9E6] border border-[#1E3A5F] text-[10px] font-bold text-[#1E3A5F]"
                    >
                      {config.audios.map((aud) => (
                        <option key={aud.id} value={aud.id}>
                          {aud.label}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Panel 2: Manajemen Template Teks Notifikasi */}
      <div className="bg-white rounded-3xl p-5 border-2 border-[#1E3A5F] shadow-[0_4px_0_#1E3A5F] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-2xl bg-[#FFB7D5] border-2 border-[#1E3A5F] flex items-center justify-center text-[#1E3A5F]">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-[#1E3A5F]">
                Template Teks Notifikasi
              </h3>
              <p className="text-[11px] text-[#1E3A5F]/70">
                Kelola teks Pagi, Siang, Sore, dan Broadcast dengan variabel dinamis
              </p>
            </div>
          </div>
        </div>

        {/* Tab Slot Template */}
        <div className="flex flex-wrap gap-1.5">
          {SLOT_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSlot(tab.id)}
              className={`px-3 py-1.5 rounded-xl border-2 border-[#1E3A5F] text-xs font-extrabold transition ${
                activeSlot === tab.id
                  ? 'bg-[#B8E0F6] text-[#1E3A5F] shadow-[0_2px_0_#1E3A5F]'
                  : 'bg-white text-[#1E3A5F]/75'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Input Judul & Isi Template */}
        <div className="space-y-2.5">
          <div>
            <label className="block text-[11px] font-extrabold text-[#1E3A5F] mb-1">
              Judul Notifikasi ({activeSlot.toUpperCase()})
            </label>
            <input
              type="text"
              value={activeTemplate.title}
              onChange={(e) => handleTemplateFieldChange('title', e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[#FFF9E6] border-2 border-[#1E3A5F] text-xs font-bold text-[#1E3A5F] focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="text-[11px] font-extrabold text-[#1E3A5F]">
                Isi Pesan Template
              </label>
              <button
                type="button"
                onClick={handleFillIndonesianPreset}
                className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#FFF9E6] border-2 border-[#1E3A5F] text-[10px] font-extrabold text-[#1E3A5F]"
              >
                <Sparkles className="w-3 h-3" />
                Isi Template Siap Pakai
              </button>
            </div>
            <textarea
              rows={3}
              value={activeTemplate.body}
              onChange={(e) => handleTemplateFieldChange('body', e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-white border-2 border-[#1E3A5F] text-xs font-medium text-[#1E3A5F] focus:outline-none"
            />
          </div>

          {/* Chip Variabel Dinamis */}
          <div>
            <p className="text-[10px] font-extrabold text-[#1E3A5F]/80 mb-1">
              Klik untuk sisipkan variabel dinamis:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {TEMPLATE_DYNAMIC_VARS.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => handleInsertVar(v)}
                  className="px-2.5 py-1 rounded-lg bg-[#EBF5FF] hover:bg-[#FFB7D5] border border-[#1E3A5F] text-[10px] font-extrabold text-[#1E3A5F]"
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          {/* Pratinjau Hasil Substitusi */}
          <div className="rounded-2xl bg-[#FFF9E6] border-2 border-[#1E3A5F] p-3 space-y-1">
            <p className="text-[10px] font-extrabold text-[#1E3A5F] uppercase">
              Pratinjau Teks Terisi
            </p>
            <p className="text-xs font-extrabold text-[#1E3A5F]">{activeTemplate.title}</p>
            <p className="text-[11px] text-[#1E3A5F]/85 leading-relaxed">{sampleRenderedBody}</p>
          </div>
        </div>

        {/* Tombol Aksi Template */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() =>
              onApplyTemplateToBroadcast(activeTemplate.title, activeTemplate.body, activeSlot)
            }
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-[#B8E0F6] border-2 border-[#1E3A5F] shadow-[0_3px_0_#1E3A5F] active:translate-y-0.5 active:shadow-none text-xs font-extrabold text-[#1E3A5F]"
          >
            <Send className="w-3.5 h-3.5" />
            Pakai di Form Broadcast
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveAll}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-[#FFB7D5] border-2 border-[#1E3A5F] shadow-[0_3px_0_#1E3A5F] active:translate-y-0.5 active:shadow-none text-xs font-extrabold text-[#1E3A5F] disabled:opacity-60"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {saving ? 'Menyimpan...' : 'Simpan Template & Suara'}
          </button>
        </div>
      </div>
    </div>
  );
}
