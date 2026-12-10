import { Bell, Clock, Play, SlidersHorizontal, Square, Volume2, VolumeX } from 'lucide-react';
import {
  AFTERNOON_NOTIF_ID,
  EVENING_NOTIF_ID,
  MORNING_NOTIF_ID,
  buildNotificationContent,
  speakNotificationText,
  stopNotificationSpeech,
  type FinancialSummarySnapshot,
  type NotificationPreferences,
} from '../lib/notifications';
import {
  BUNDLED_CUSTOM_SOUND_URL,
  getAudioForSlot,
  loadAdminNotificationConfigLocal,
  playAudioDataUrl,
  stopCustomAudioPlayback,
} from '../lib/adminNotificationConfig';
import { CatAvatarSvg } from './PastelIllustrations';

interface NotificationSettingsModalProps {
  prefs: NotificationPreferences;
  snapshot: FinancialSummarySnapshot;
  onChange: (next: NotificationPreferences) => void;
  onClose: () => void;
  onSaveAndActivate: () => void;
  onSendTestNotification: () => void;
}

export function NotificationSettingsModal({
  prefs,
  snapshot,
  onChange,
  onClose,
  onSaveAndActivate,
  onSendTestNotification,
}: NotificationSettingsModalProps) {
  const preview = buildNotificationContent('pagi', snapshot, prefs);

  const update = <K extends keyof NotificationPreferences>(
    key: K,
    value: NotificationPreferences[K],
  ) => {
    onChange({ ...prefs, [key]: value });
  };

  const handlePreviewSpeech = async () => {
    stopCustomAudioPlayback();
    await speakNotificationText(preview.speechText, {
      rate: prefs.ttsRate,
      volume: prefs.ttsVolume,
      lang: 'id-ID',
      force: true,
    });
  };

  const handlePreviewCustomSound = async () => {
    await stopNotificationSpeech();
    const adminCfg = loadAdminNotificationConfigLocal();
    const slotAudio = getAudioForSlot(adminCfg, 'pagi');
    await playAudioDataUrl(
      slotAudio?.dataUrl || BUNDLED_CUSTOM_SOUND_URL,
      prefs.ttsVolume,
      slotAudio?.playbackRate ?? 1.0,
    );
  };

  const handleStopSpeech = async () => {
    stopCustomAudioPlayback();
    await stopNotificationSpeech();
  };

  const handleCloseCleanly = () => {
    stopCustomAudioPlayback();
    void stopNotificationSpeech();
    onClose();
  };

  const handleTestClick = () => {
    stopCustomAudioPlayback();
    void stopNotificationSpeech();
    onSendTestNotification();
  };

  const handleSaveClick = () => {
    stopCustomAudioPlayback();
    void stopNotificationSpeech();
    onSaveAndActivate();
  };

  return (
    <div
      onClick={handleCloseCleanly}
      className="fixed inset-0 z-50 bg-[#1E3A5F]/40 flex items-center justify-center p-3"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative bg-white w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-3xl p-5 border-2 border-[#1E3A5F] shadow-[0_6px_0_#1E3A5F] text-left"
      >
        <svg className="absolute -top-2 -left-3 w-20 opacity-80 pointer-events-none" viewBox="0 0 140 80">
          <path
            d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z"
            fill="#E0F2FE"
            stroke="#1E3A5F"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </svg>
        <svg className="absolute -top-2 -right-3 w-20 opacity-80 pointer-events-none" viewBox="0 0 140 80">
          <path
            d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z"
            fill="#FCE7F3"
            stroke="#1E3A5F"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </svg>

        <div className="text-center relative z-10">
          <div className="w-14 h-14 mx-auto rounded-full bg-[#B8E0F6] border-2 border-[#1E3A5F] p-1 flex items-center justify-center">
            <CatAvatarSvg />
          </div>
          <h4 className="font-extrabold text-[#1E3A5F] text-base mt-2.5">
            Pengingat & Suara Bacaan
          </h4>
          <p className="text-[11px] text-[#1E3A5F]/75 mt-0.5">
            Atur jadwal pagi, siang, sore, suara TTS Indonesia, dan isi ringkasan.
          </p>
        </div>

        {/* Mode Suara & TTS */}
        <div className="mt-4 rounded-2xl border-2 border-[#1E3A5F] bg-[#FFF9E6] p-3 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#1E3A5F]">
            <Volume2 className="w-4 h-4" />
            <span>Mode Suara Notifikasi</span>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => update('soundMode', 'custom_audio')}
              className={`py-2 px-1.5 rounded-xl border-2 border-[#1E3A5F] text-[10px] font-extrabold transition ${
                prefs.soundMode === 'custom_audio'
                  ? 'bg-[#B8E0F6] text-[#1E3A5F] shadow-[0_2px_0_#1E3A5F]'
                  : 'bg-white text-[#1E3A5F]/75'
              }`}
            >
              Suara Custom
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...prefs, soundMode: 'tts', ttsEnabled: true })}
              className={`py-2 px-1.5 rounded-xl border-2 border-[#1E3A5F] text-[10px] font-extrabold transition ${
                prefs.soundMode === 'tts'
                  ? 'bg-[#FFB7D5] text-[#1E3A5F] shadow-[0_2px_0_#1E3A5F]'
                  : 'bg-white text-[#1E3A5F]/75'
              }`}
            >
              Baca Suara (TTS)
            </button>
            <button
              type="button"
              onClick={() => update('soundMode', 'standard')}
              className={`py-2 px-1.5 rounded-xl border-2 border-[#1E3A5F] text-[10px] font-extrabold transition ${
                prefs.soundMode === 'standard'
                  ? 'bg-[#FFF9E6] text-[#1E3A5F] shadow-[0_2px_0_#1E3A5F]'
                  : 'bg-white text-[#1E3A5F]/75'
              }`}
            >
              Standar HP
            </button>
          </div>

          <p className="text-[10px] leading-relaxed text-[#1E3A5F]/80">
            {prefs.soundMode === 'custom_audio'
              ? 'Memakai suara custom sound_notifikasi.mp3 bawaan APK (berbunyi aktif walau aplikasi ditutup) & variasi slot dari Admin.'
              : prefs.soundMode === 'tts'
                ? 'Channel hening aktif (tanpa bunyi ting bawaan Android), ringkasan dibacakan dengan suara bahasa Indonesia.'
                : 'Menggunakan nada notifikasi standar perangkat Android.'}
          </p>

          {prefs.soundMode === 'custom_audio' && (
            <button
              type="button"
              onClick={handlePreviewCustomSound}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-xl bg-[#B8E0F6] border-2 border-[#1E3A5F] text-[11px] font-extrabold text-[#1E3A5F] shadow-[0_2px_0_#1E3A5F]"
            >
              <Play className="w-3.5 h-3.5" />
              Putar Pratinjau Suara Custom
            </button>
          )}

          <label className="flex items-center justify-between p-2 rounded-xl bg-white border border-[#1E3A5F] text-[11px] font-bold text-[#1E3A5F]">
            <span className="flex items-center gap-1.5">
              {prefs.ttsEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              Bacakan Isi Notifikasi (id-ID)
            </span>
            <input
              type="checkbox"
              checked={prefs.ttsEnabled}
              onChange={(e) => update('ttsEnabled', e.target.checked)}
              className="w-4 h-4 accent-[#1E3A5F]"
            />
          </label>

          {prefs.ttsEnabled && (
            <div className="space-y-2 pt-1">
              <div>
                <div className="flex items-center justify-between text-[10px] font-bold text-[#1E3A5F] mb-0.5">
                  <span>Kecepatan Suara</span>
                  <span>{prefs.ttsRate.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.7}
                  max={1.4}
                  step={0.05}
                  value={prefs.ttsRate}
                  onChange={(e) => update('ttsRate', parseFloat(e.target.value))}
                  className="w-full accent-[#1E3A5F]"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-[10px] font-bold text-[#1E3A5F] mb-0.5">
                  <span>Volume Suara</span>
                  <span>{Math.round(prefs.ttsVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={1.0}
                  step={0.05}
                  value={prefs.ttsVolume}
                  onChange={(e) => update('ttsVolume', parseFloat(e.target.value))}
                  className="w-full accent-[#1E3A5F]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handlePreviewSpeech}
                  className="flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-xl bg-[#B8E0F6] border-2 border-[#1E3A5F] text-[11px] font-extrabold text-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] active:translate-y-0.5 active:shadow-none"
                >
                  <Play className="w-3.5 h-3.5" />
                  Tes Baca Suara
                </button>
                <button
                  type="button"
                  onClick={handleStopSpeech}
                  className="flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-xl bg-white border-2 border-[#1E3A5F] text-[11px] font-bold text-[#1E3A5F]"
                >
                  <Square className="w-3.5 h-3.5" />
                  Hentikan
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Jadwal Otomatis Pagi, Siang, Sore */}
        <div className="mt-3 rounded-2xl border-2 border-[#1E3A5F] bg-[#EBF5FF] p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#1E3A5F]">
            <Clock className="w-4 h-4" />
            <span>Jadwal Otomatis Pagi, Siang & Sore</span>
          </div>

          <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white border border-[#1E3A5F]">
            <label className="flex items-center gap-2 text-[11px] font-bold text-[#1E3A5F]">
              <input
                type="checkbox"
                checked={prefs.morningEnabled}
                onChange={(e) => update('morningEnabled', e.target.checked)}
                className="w-4 h-4 accent-[#1E3A5F]"
              />
              <span>Pagi (ID {MORNING_NOTIF_ID})</span>
            </label>
            <input
              type="time"
              value={prefs.morningTime}
              disabled={!prefs.morningEnabled}
              onChange={(e) => update('morningTime', e.target.value)}
              className="px-2 py-0.5 rounded-lg border border-[#1E3A5F] bg-[#FFF9E6] text-[11px] font-bold text-[#1E3A5F] disabled:opacity-40"
            />
          </div>

          <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white border border-[#1E3A5F]">
            <label className="flex items-center gap-2 text-[11px] font-bold text-[#1E3A5F]">
              <input
                type="checkbox"
                checked={prefs.afternoonEnabled}
                onChange={(e) => update('afternoonEnabled', e.target.checked)}
                className="w-4 h-4 accent-[#1E3A5F]"
              />
              <span>Siang (ID {AFTERNOON_NOTIF_ID})</span>
            </label>
            <input
              type="time"
              value={prefs.afternoonTime}
              disabled={!prefs.afternoonEnabled}
              onChange={(e) => update('afternoonTime', e.target.value)}
              className="px-2 py-0.5 rounded-lg border border-[#1E3A5F] bg-[#FFF9E6] text-[11px] font-bold text-[#1E3A5F] disabled:opacity-40"
            />
          </div>

          <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white border border-[#1E3A5F]">
            <label className="flex items-center gap-2 text-[11px] font-bold text-[#1E3A5F]">
              <input
                type="checkbox"
                checked={prefs.eveningEnabled}
                onChange={(e) => update('eveningEnabled', e.target.checked)}
                className="w-4 h-4 accent-[#1E3A5F]"
              />
              <span>Sore (ID {EVENING_NOTIF_ID})</span>
            </label>
            <input
              type="time"
              value={prefs.eveningTime}
              disabled={!prefs.eveningEnabled}
              onChange={(e) => update('eveningTime', e.target.value)}
              className="px-2 py-0.5 rounded-lg border border-[#1E3A5F] bg-[#FFF9E6] text-[11px] font-bold text-[#1E3A5F] disabled:opacity-40"
            />
          </div>
        </div>

        {/* Kustomisasi Isi Ringkasan & Format Sapaan */}
        <div className="mt-3 rounded-2xl border-2 border-[#1E3A5F] bg-[#FFF0F6] p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#1E3A5F]">
            <SlidersHorizontal className="w-4 h-4" />
            <span>Isi Ringkasan & Sapaan</span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex items-center gap-1.5 p-2 rounded-xl bg-white border border-[#1E3A5F] text-[10px] font-bold text-[#1E3A5F]">
              <input
                type="checkbox"
                checked={prefs.includeExpense}
                onChange={(e) => update('includeExpense', e.target.checked)}
                className="w-3.5 h-3.5 accent-[#1E3A5F]"
              />
              <span>Pengeluaran</span>
            </label>
            <label className="flex items-center gap-1.5 p-2 rounded-xl bg-white border border-[#1E3A5F] text-[10px] font-bold text-[#1E3A5F]">
              <input
                type="checkbox"
                checked={prefs.includeBalance}
                onChange={(e) => update('includeBalance', e.target.checked)}
                className="w-3.5 h-3.5 accent-[#1E3A5F]"
              />
              <span>Saldo & Masuk</span>
            </label>
            <label className="flex items-center gap-1.5 p-2 rounded-xl bg-white border border-[#1E3A5F] text-[10px] font-bold text-[#1E3A5F]">
              <input
                type="checkbox"
                checked={prefs.includeDebts}
                onChange={(e) => update('includeDebts', e.target.checked)}
                className="w-3.5 h-3.5 accent-[#1E3A5F]"
              />
              <span>Utang & Piutang</span>
            </label>
            <label className="flex items-center gap-1.5 p-2 rounded-xl bg-white border border-[#1E3A5F] text-[10px] font-bold text-[#1E3A5F]">
              <input
                type="checkbox"
                checked={prefs.includeGoals}
                onChange={(e) => update('includeGoals', e.target.checked)}
                className="w-3.5 h-3.5 accent-[#1E3A5F]"
              />
              <span>Anggaran & Target</span>
            </label>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-[#1E3A5F] mb-1">
              Format Sapaan (gunakan {'{nama}'} dan {'{waktu}'})
            </label>
            <input
              type="text"
              value={prefs.greetingTemplate}
              onChange={(e) => update('greetingTemplate', e.target.value)}
              placeholder="Halo {nama}, ini ringkasan keuangan {waktu} kamu."
              className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-[#1E3A5F] text-[11px] font-medium text-[#1E3A5F]"
            />
          </div>

          <div className="rounded-xl bg-white border border-[#1E3A5F] p-2.5">
            <p className="text-[10px] font-extrabold text-[#1E3A5F]">{preview.title}</p>
            <p className="text-[10px] text-[#1E3A5F]/80 whitespace-pre-line mt-0.5 leading-relaxed">
              {preview.largeBody}
            </p>
          </div>
        </div>

        {/* Tombol Tes & Simpan */}
        <button
          type="button"
          onClick={handleTestClick}
          className="mt-3 w-full flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-[#FFF9E6] hover:bg-[#B8E0F6]/40 text-[#1E3A5F] border-2 border-[#1E3A5F] shadow-[0_3px_0_#1E3A5F] active:translate-y-0.5 active:shadow-none font-extrabold text-xs transition"
        >
          <Bell className="w-4 h-4" />
          <span>Kirim Tes Notif Sekarang</span>
        </button>

        <div className="grid grid-cols-2 gap-2.5 mt-3">
          <button
            type="button"
            onClick={handleCloseCleanly}
            className="py-2.5 rounded-2xl bg-white text-[#1E3A5F] font-bold text-xs border-2 border-[#1E3A5F]"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={handleSaveClick}
            className="py-2.5 rounded-2xl bg-[#FFB7D5] text-[#1E3A5F] font-extrabold text-xs border-2 border-[#1E3A5F] shadow-[0_3px_0_#1E3A5F] active:translate-y-0.5 active:shadow-none transition"
          >
            Simpan & Aktifkan
          </button>
        </div>
      </div>
    </div>
  );
}
