import { useRemoteUiDraft } from '@/lib/store/remote-ui-drafts';
import { WorkspaceFileInput } from '@/components/workspace-file-input';
import { isAndroidWorkspace, isWebWorkspace, subscribeWorkspaceConnection, workspaceConnected } from '@/lib/web-connection';
import { workspaceLocalStorage } from '@shared/utils/browserWorkspaceStorage';
import { SecondarySidebar } from '@/components/workspace-sidebar';
import SearchableSelect from '@shared/components/SearchableSelect';
import { LANGUAGES } from '@/lib/languages';
import { useDictationInputLanguage, setDictationInputLanguage } from '@/lib/store/dictation-settings';
import { WorkspaceHeader } from '@/components/app-shell/workspace-header';
import { LiveDictation } from './live-dictation';
import { DictationErrorDetails } from './dictation-error-details';
import { DictationSetup } from './dictation-setup';
import {
  segTimeRange,
  formatTranscriptExport,
  preferredTranscript,
  canExportTranscriptSubtitles,
  type TranscriptExportFormat,
} from '@shared/utils/transcriptionFormat';
import { RecordingInputs } from '@/components/recording-inputs';
import { SetUpLink } from '@/components/engine-notice';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  Clock3Icon,
  KeyboardIcon,
  LanguagesIcon,
  PauseIcon,
  PlayIcon,
  XIcon,
  CopyIcon,
  DownloadIcon,
  FileTextIcon,
  HistoryIcon,
  MicIcon,
  SquareIcon,
  UploadIcon,
  Trash2Icon,
} from 'lucide-react';
import { toast } from 'sonner';
import { runRendererTask } from '@/lib/global-error-recovery';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { VirtualList } from '@/components/virtual-list';
import { WaveformPlayer } from '@/components/waveform-player';
import { useRecording } from '@/hooks/use-recording';
import { apiJson, describeError } from '@/lib/api/client';
import { TranscriptionFailure } from './transcription-failure';
import { setCloneSetting } from '@/lib/store/clone-settings';
import { cn } from '@/lib/utils';
import {
  addTranscription,
  loadTranscriptions,
  subscribeTranscriptions,
  removeTranscription,
  TRANSCRIPTIONS_KEY,
  TRANSCRIPTION_EVENT,
  type TranscriptEntry,
} from '@shared/utils/transcriptionsStore';
import { formatRelative } from '@/features/clone/format';
import { useNativeShortcut } from '@/hooks/use-native-dictation';
import {
  cancelTranscription,
  clearTranscriptionFailure,
  setTranscriptionsViewing,
  startTranscription,
  useTranscriptionJob,
} from './transcription-job';
import { saveLocalFile } from '@/lib/local-export';
import { formatShortcut } from '@shared/utils/dictationShortcut';

export function TranscriptionsPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const connected = useSyncExternalStore(subscribeWorkspaceConnection, workspaceConnected);
  const live = useMemo(() => new LiveDictation(), []);
  const liveState = useSyncExternalStore(live.subscribe, live.getSnapshot);
  const liveBusy = ['starting', 'recording', 'transcribing'].includes(liveState.stage);
  useEffect(() => () => live.cancel(), [live]);
  const [entries, setEntries] = useState(loadTranscriptions);
  const [selectedId, setSelectedId] = useRemoteUiDraft<number | null>('transcription-selection', null);
  const [search, setSearch] = useState('');
  const [url, setUrl] = useState<string | null>(null);
  const inputLanguage = useDictationInputLanguage();
  const job = useTranscriptionJob();
  const { running: busy, error: failed, file, savedId } = job;
  const [confirmClear, setConfirmClear] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const shortcut = useNativeShortcut();
  const dictationReadiness = useQuery({
    queryKey: ['transcription-readiness'],
    queryFn: () => apiJson<{ ready: boolean }>('/dictation/readiness'),
    refetchInterval: (query) => (query.state.data?.ready === false ? 15_000 : false),
  });
  const fileReadiness = dictationReadiness;
  const transcribe = async (audio: File) => {
    const outcome = await startTranscription(audio, 'accurate', { language: inputLanguage });
    if (outcome === 'not-ready') void fileReadiness.refetch();
  };
  const recording = useRecording((audio) => void transcribe(audio));
  const capturing =
    liveBusy || recording.isStarting || recording.isRecording || recording.isCleaning;
  useEffect(() => {
    setTranscriptionsViewing(true);
    const unsubscribe = subscribeTranscriptions(setEntries);
    return () => {
      setTranscriptionsViewing(false);
      unsubscribe();
    };
  }, []);
  useEffect(() => {
    // A job that finished while this page was unmounted: show its result.
    if (savedId !== null) setSelectedId(savedId);
  }, [savedId]);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  const historyRef = useRef<HTMLDivElement>(null);
  const visible = useMemo(
    () =>
      entries.filter((entry) =>
        (preferredTranscript(entry) + ' ' + entry.text + ' ' + entry.language)
          .toLocaleLowerCase()
          .includes(search.trim().toLocaleLowerCase()),
      ),
    [entries, search],
  );
  const selected = visible.find((entry) => entry.id === selectedId);
  const [correction, setCorrection] = useRemoteUiDraft<string | null>(`transcription-edit:${selectedId}`, null);
  const saveCorrection = () => {
    if (!selected || correction === null || !correction.trim()) return;
    try {
      const next = loadTranscriptions().map((entry) =>
        entry.id === selected.id ? { ...entry, refined_text: correction.trim() } : entry,
      );
      workspaceLocalStorage.setItem(TRANSCRIPTIONS_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(TRANSCRIPTION_EVENT));
      setEntries(next);
      setCorrection(null);
    } catch {
      toast.error(t('modelSettings.failed'));
    }
  };
  const subtitlesAvailable = useMemo(
    () => !!selected && canExportTranscriptSubtitles(selected),
    [selected],
  );
  useEffect(() => {
    const next = visible[0]?.id ?? null;
    if (!visible.some((entry) => entry.id === selectedId) && selectedId !== next) {
      setSelectedId(next);
    }
  }, [selectedId, visible]);
  const remove = (id: number) => {
    try {
      removeTranscription(id);
      if (selectedId === id) setSelectedId(null);
    } catch {
      toast.error(t('modelSettings.failed'));
    }
  };
  const clearAll = () => {
    if (busy || capturing) return;
    try {
      workspaceLocalStorage.setItem(TRANSCRIPTIONS_KEY, '[]');
      setEntries([]);
      setSelectedId(null);
      setConfirmClear(false);
      window.dispatchEvent(new CustomEvent(TRANSCRIPTION_EVENT));
    } catch {
      toast.error(t('modelSettings.failed'));
    }
  };
  const exportText = async (
    list: TranscriptEntry[],
    format: TranscriptExportFormat = 'history',
  ) => {
    try {
      const text = formatTranscriptExport(list, { format });
      const result = await saveLocalFile(
        new Blob([text], {
          type:
            format === 'srt' ? 'application/x-subrip;charset=utf-8' : 'text/plain;charset=utf-8',
        }),
        format === 'history'
          ? `transcriptions_${new Date().toISOString().slice(0, 10)}.txt`
          : `transcript.${format === 'srt' ? 'srt' : 'txt'}`,
      );
      if (!result.canceled) toast.success(t('transcriptions.exported'));
    } catch (cause) {
      toast.error(t('clone.download_failed', { message: describeError(cause) }));
    }
  };
  const startLiveDictation = () =>
    live.start((entry) => {
      const saved = addTranscription(entry);
      setEntries(loadTranscriptions());
      setSelectedId(saved.id);
    }, recording.selectedInputId || undefined);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <WorkspaceHeader>
        <h1 className="text-sm font-medium">{t('nav.transcribe')}</h1>
      </WorkspaceHeader>
      <div className="flex min-h-0 flex-1 @max-[40rem]:flex-col">
        <SecondarySidebar
          title={t('projects.history')}
          icon={HistoryIcon}
          variant="library"
          className="flex flex-col"
          meta={entries.length}
          defaultCollapsed={isAndroidWorkspace() && window.matchMedia('(max-width: 767px)').matches}
        >
          {entries.length === 0 ? (
            <div className="grid min-h-32 flex-1 place-items-center px-4 text-center text-muted-foreground">
              <div className="space-y-2">
                <span className="mx-auto grid size-9 place-items-center rounded-xl border border-border/45 bg-background/45 text-muted-foreground">
                  <HistoryIcon className="size-4" aria-hidden="true" />
                </span>
                <p className="max-w-40 text-xs leading-5">{t('transcriptions.empty_title')}</p>
              </div>
            </div>
          ) : null}
          {entries.length > 0 ? (
            <Input
              aria-label={t('transcriptions.search_placeholder')}
              placeholder={t('transcriptions.search_placeholder')}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          ) : null}
          {entries.length > 0 && (
            <div ref={historyRef} className="mt-3 min-h-0 flex-1 overflow-y-auto">
              <VirtualList
                items={visible}
                scrollRef={historyRef}
                getKey={(entry) => entry.id}
                activeKey={selectedId}
                estimateSize={72}
                rowClassName="pb-1"
                renderRow={(entry) => (
                  <button
                    key={entry.id}
                    className={cn(
                      'w-full rounded-xl border border-transparent px-3 py-2.5 text-left text-sm transition-[color,background-color,border-color,box-shadow] hover:border-border/55 hover:bg-accent/60',
                      selectedId === entry.id &&
                        'border-primary/20 bg-primary/[0.07] shadow-[inset_2px_0_0_var(--primary)]',
                    )}
                    aria-pressed={selectedId === entry.id}
                    onClick={() => setSelectedId(entry.id)}
                  >
                    <p className="line-clamp-2 text-[13px] leading-5 font-medium" dir="auto">
                      {preferredTranscript(entry)}
                    </p>
                    <div className="mt-1 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                      <span className="inline-flex min-w-0 items-center gap-1">
                        <Clock3Icon className="size-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {formatRelative(entry.timestamp, i18n.language)}
                        </span>
                      </span>
                      {entry.language && entry.language !== 'unknown' ? (
                        <span className="inline-flex min-w-0 items-center gap-1">
                          <LanguagesIcon className="size-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{entry.language}</span>
                        </span>
                      ) : null}
                      {Number(entry.duration_s) > 0 ? (
                        <span className="shrink-0 tabular-nums">
                          {Number(entry.duration_s).toFixed(1)}s
                        </span>
                      ) : null}
                    </div>
                  </button>
                )}
              />
            </div>
          )}
          {entries.length > 0 && (
            <Button variant="ghost" onClick={() => void exportText(entries)}>
              <DownloadIcon />
              {t('transcriptions.export_title')}
            </Button>
          )}
          {entries.length > 0 && confirmClear ? (
            <div className="space-y-2 p-3 text-xs">
              <p>
                {t('transcriptions.clear_title')} ({entries.length})
              </p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={busy || capturing}
                  onClick={clearAll}
                >
                  {t('common.confirm')}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmClear(false)}>
                  {t('common.cancel')}
                </Button>
              </div>
            </div>
          ) : entries.length > 0 ? (
            <Button
              variant="ghost"
              disabled={!entries.length || busy || capturing}
              onClick={() => setConfirmClear(true)}
            >
              <Trash2Icon />
              {t('transcriptions.clear_title')}
            </Button>
          ) : null}
        </SecondarySidebar>
        <section className="flex min-w-0 flex-1 flex-col">
          <div className="border-b border-border/50 px-6 py-4">
            <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center gap-2 rounded-xl border border-border/60 bg-muted/20 p-2">
              <Link
                to="/settings/models"
                className={buttonVariants({ variant: 'ghost', size: 'sm' })}
              >
                {t('nimi.configuration')}
              </Link>
              <Link
                to="/settings/general"
                className={buttonVariants({ variant: 'ghost', size: 'sm' })}
              >
                {t('settings.llmskills_dictation_refinement_name')}
              </Link>
              <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                <span className="whitespace-nowrap">{t('transcriptions.input_language')}</span>
                <SearchableSelect
                  value={inputLanguage}
                  onChange={setDictationInputLanguage}
                  options={LANGUAGES.map((language) => ({
                    value: language,
                    label: language === 'Auto' ? t('clone.auto') : language,
                  }))}
                  disabled={busy || capturing}
                  ariaLabel={t('transcriptions.input_language')}
                  menuPortal
                />
              </div>
              <WorkspaceFileInput
                workspaceKey="transcriptions/audio"
                disabled={busy || capturing || !connected || !fileReadiness.data?.ready}
                ref={input}
                type="file"
                accept="audio/*,.wav,.mp3,.m4a,.flac,.ogg,.webm"
                className="hidden"
                onChange={(event) => {
                  const audio = event.target.files?.[0];
                  event.target.value = '';
                  if (audio) void transcribe(audio);
                }}
              />
              {(entries.length > 0 || busy || capturing) && (
                <>
                  <Button
                    variant="outline"
                    disabled={busy || capturing || !connected || !fileReadiness.data?.ready}
                    onClick={() => input.current?.click()}
                  >
                    <UploadIcon />
                    {t('clone.upload_audio')}
                  </Button>
                  <Button
                    variant={recording.isRecording ? 'destructive' : 'outline'}
                    disabled={
                      busy ||
                      liveBusy ||
                      recording.isStarting ||
                      recording.isCleaning ||
                      !connected || !fileReadiness.data?.ready
                    }
                    onClick={() =>
                      recording.isRecording ? recording.stop() : void recording.start()
                    }
                  >
                    {recording.isRecording ? <SquareIcon /> : <MicIcon />}
                    {t(recording.isRecording ? 'clone.stop_recording' : 'clone.record')}
                    {recording.isRecording && (
                      <span className="tabular-nums">{Math.floor(recording.seconds)}s</span>
                    )}
                  </Button>
                  {!liveBusy ? (
                    <Button
                      variant="outline"
                      disabled={busy || capturing || !connected || !dictationReadiness.data?.ready}
                      title={
                        shortcut.data?.accelerator
                          ? `${t('engineSidebar.dictation')} · ${formatShortcut(shortcut.data.accelerator)}`
                          : undefined
                      }
                      onClick={() => void startLiveDictation()}
                    >
                      <KeyboardIcon />
                      {t('engineSidebar.dictation')}
                      {shortcut.data?.accelerator ? (
                        <kbd className="hidden rounded border border-border/50 bg-background/30 px-1.5 py-0.5 font-mono text-[10px] font-normal text-muted-foreground lg:inline">
                          {formatShortcut(shortcut.data.accelerator)}
                        </kbd>
                      ) : null}
                    </Button>
                  ) : (
                    <>
                      {liveState.stage === 'recording' && (
                        <>
                          <Button
                            variant="outline"
                            onClick={() => live.pause()}
                            aria-label={t(liveState.paused ? 'common.resume' : 'common.pause')}
                          >
                            {liveState.paused ? <PlayIcon /> : <PauseIcon />}
                            {t(liveState.paused ? 'common.resume' : 'common.pause')}
                          </Button>
                          <Button onClick={() => void live.stop()}>
                            <SquareIcon />
                            {t('common.stop')}
                          </Button>
                        </>
                      )}
                      <Button variant="ghost" onClick={() => live.cancel()}>
                        {t('common.cancel')}
                      </Button>
                    </>
                  )}
                  {busy && (
                    <>
                      <span role="status" className="text-sm text-muted-foreground">
                        {t('referenceAsr.busy')}
                      </span>
                      <Button
                        variant="ghost"
                        onClick={() => {
                          cancelTranscription();
                        }}
                      >
                        {t('common.cancel')}
                      </Button>
                    </>
                  )}
                </>
              )}
            </div>
          </div>
          <p className="mx-auto w-full max-w-4xl px-6 py-2 text-xs text-muted-foreground">{t(isWebWorkspace ? 'transcriptions.remote_input_language_scope' : 'transcriptions.input_language_scope')}</p>
          {!connected || !dictationReadiness.data?.ready && !dictationReadiness.isPending && (
            <DictationSetup onReady={() => void dictationReadiness.refetch()} />
          )}
          <div className="border-b border-border/50 px-6 py-3">
            <details className="mx-auto w-full max-w-4xl">
              <summary className="cursor-pointer text-xs text-muted-foreground">
                {t('recording.input_device')}
              </summary>
              <div className="mt-3 max-w-xl">
                <RecordingInputs rec={recording} disabled={busy || liveBusy} />
              </div>
            </details>
          </div>
          {(liveBusy ||
            liveState.stage === 'error' ||
            (liveState.stage === 'done' && !liveState.text)) && (
            <div className="space-y-2 border-b border-border/50 px-6 py-4">
              <div
                className="flex items-center gap-3 text-sm"
                role={liveState.stage === 'error' ? undefined : 'status'}
              >
                <KeyboardIcon className="size-4 text-primary" />
                <span>
                  {liveState.stage === 'error'
                    ? t('transcriptions.failed')
                    : liveState.stage === 'done'
                      ? t('capture.no_speech')
                      : liveState.modelStage
                        ? t(
                            liveState.modelStage === 'downloading'
                              ? 'capture.model_downloading'
                              : 'capture.model_loading',
                          )
                        : t(
                            liveState.stage === 'recording'
                              ? liveState.paused
                                ? 'common.pause'
                                : 'capture.listening_label'
                              : liveState.stage === 'transcribing'
                                ? 'capture.transcribing_label'
                                : 'common.loading',
                          )}
                </span>
                {liveState.issue === 'model' && <SetUpLink family="dictation" />}
                {liveState.stage === 'error' && liveState.text && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      void navigator.clipboard
                        .writeText(liveState.text)
                        .then(() => toast.success(t('transcriptions.copied')))
                        .catch(() => toast.error(t('transcriptions.copy_failed')))
                    }
                  >
                    <CopyIcon />
                    {t('transcriptions.copy')}
                  </Button>
                )}
                {!liveBusy && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => live.cancel()}
                    aria-label={t('common.dismiss')}
                  >
                    <XIcon />
                  </Button>
                )}
              </div>
              {liveState.stage === 'error' && <DictationErrorDetails detail={liveState.errorDetail} />}
              {liveState.text && (
                <p
                  className="max-w-4xl select-text text-sm leading-relaxed whitespace-pre-wrap"
                  aria-live="polite"
                >
                  {liveState.text}
                </p>
              )}
            </div>
          )}
          {failed && (
            <TranscriptionFailure
              failure={failed}
              retryDisabled={!file || busy}
              onRetry={() => file && void transcribe(file)}
              onDismiss={clearTranscriptionFailure}
            />
          )}
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
            {selected ? (
              <article className="mx-auto max-w-4xl space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Clock3Icon className="size-3" aria-hidden="true" />
                      {new Date(selected.timestamp).toLocaleString()}
                    </span>
                    {selected.language && selected.language !== 'unknown' ? (
                      <span className="inline-flex items-center gap-1">
                        <LanguagesIcon className="size-3" aria-hidden="true" />
                        {selected.language}
                      </span>
                    ) : null}
                    {selected.input_language && <span className="text-xs text-muted-foreground">{t('transcriptions.input_language')}: {selected.input_language}</span>}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        void navigator.clipboard
                          .writeText(preferredTranscript(selected))
                          .then(() => toast.success(t('transcriptions.copied')))
                          .catch(() => toast.error(t('transcriptions.copy_failed')))
                      }
                    >
                      <CopyIcon />
                      {t('transcriptions.copy')}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => void exportText([selected])}>
                      <DownloadIcon />
                      {t('transcriptions.export')}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void exportText([selected], 'text')}
                    >
                      <FileTextIcon />
                      {t('transcriptions.export_plain')}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={!subtitlesAvailable}
                      aria-describedby={
                        !subtitlesAvailable ? 'transcript-subtitle-hint' : undefined
                      }
                      title={t('transcriptions.original_transcript')}
                      onClick={() => void exportText([selected], 'srt')}
                    >
                      <DownloadIcon />
                      {t('transcriptions.export_srt')}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t('transcriptions.delete')}
                      onClick={() => remove(selected.id)}
                    >
                      <Trash2Icon />
                    </Button>
                  </div>
                </div>
                {!subtitlesAvailable && (
                  <p id="transcript-subtitle-hint" className="text-xs text-muted-foreground">
                    {t('transcriptions.timestamps_unavailable')}
                  </p>
                )}
                {correction === null ? (
                  <div className="space-y-2">
                    <p className="whitespace-pre-wrap text-base leading-7" dir="auto">
                      {preferredTranscript(selected)}
                    </p>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setCorrection(preferredTranscript(selected))}
                    >
                      {t('clone.edit')}
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Textarea
                      value={correction}
                      onChange={(event) => setCorrection(event.target.value)}
                      aria-label={t('transcriptions.original_transcript')}
                      className="min-h-32"
                    />
                    <Button size="sm" disabled={!correction.trim()} onClick={saveCorrection}>
                      {t('common.save')}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setCorrection(null)}>
                      {t('common.cancel')}
                    </Button>
                  </div>
                )}
                {selected.refined_text && selected.refined_text.trim() !== selected.text.trim() ? (
                  <details className="rounded-lg border border-border/50 p-4">
                    <summary className="cursor-pointer text-sm font-medium text-muted-foreground">
                      {t('transcriptions.original_transcript')}
                    </summary>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-muted-foreground">
                      {selected.text}
                    </p>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void navigator.clipboard
                          .writeText(selected.text)
                          .then(() => toast.success(t('transcriptions.copied')))
                          .catch(() => toast.error(t('transcriptions.copy_failed')))
                      }
                    >
                      <CopyIcon />
                      {t('transcriptions.copy')}
                    </Button>
                  </details>
                ) : null}
                {selected.segments?.length > 0 && (
                  <details className="text-sm">
                    <summary className="cursor-pointer text-muted-foreground">
                      {t('transcriptions.segments_title')}
                    </summary>
                    <div className="mt-3 space-y-3">
                      {selected.segments.map((segment, index) => (
                        <p key={index}>
                          <span className="mr-3 font-mono text-xs text-muted-foreground">
                            {segTimeRange(segment)}
                          </span>
                          {segment.speaker ? (
                            <span className="mr-2 font-medium text-foreground">
                              {segment.speaker}
                            </span>
                          ) : null}
                          {segment.text}
                        </p>
                      ))}
                    </div>
                  </details>
                )}
                <Button
                  variant="outline"
                  onClick={() => {
                    const language =
                      selected.language && selected.language !== 'unknown'
                        ? selected.language
                        : undefined;
                    setCloneSetting('text', preferredTranscript(selected));
                    if (language) setCloneSetting('language', language);
                    runRendererTask('Reuse transcription in voice cloning', () =>
                      navigate({ to: '/clone' }),
                    );
                  }}
                >
                  <FileTextIcon />
                  {t('clone.history_reuse')}
                </Button>
              </article>
            ) : (
              <div className="mx-auto flex min-h-[28rem] max-w-lg flex-col items-center justify-center px-6 text-center">
                <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  {search ? <FileTextIcon className="size-6" /> : <MicIcon className="size-6" />}
                </div>
                <h2 className="text-lg font-semibold">
                  {t(search ? 'transcriptions.empty_search_title' : 'transcriptions.empty_title')}
                </h2>
                {search ? (
                  <p className="mt-2 text-sm text-muted-foreground">
                    {t('transcriptions.empty_search_desc')}
                  </p>
                ) : !busy && !capturing ? (
                  <div className="mt-6 flex flex-wrap justify-center gap-2">
                    <Button
                      disabled={busy || capturing || !connected || !dictationReadiness.data?.ready}
                      onClick={() => void startLiveDictation()}
                    >
                      <KeyboardIcon />
                      {t('transcriptions.capture')}
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busy || capturing || !connected || !fileReadiness.data?.ready}
                      onClick={() => input.current?.click()}
                    >
                      <UploadIcon />
                      {t('clone.upload_audio')}
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busy || capturing || !connected || !fileReadiness.data?.ready}
                      onClick={() => void recording.start()}
                    >
                      <MicIcon />
                      {t('clone.record')}
                    </Button>
                  </div>
                ) : null}
              </div>
            )}
          </div>
          {url && (
            <div className="shrink-0 border-t border-border/50 p-4">
              <p className="mb-2 truncate text-xs text-muted-foreground">{file?.name}</p>
              <WaveformPlayer key={url} src={url} source="transcription-reference" />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
