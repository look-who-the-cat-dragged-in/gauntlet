import { ArrowLeft, ArrowRight, CircleCheck, ImagePlus, Info, TriangleAlert, Trash2, X } from 'lucide-react';
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { backend, mediaUrl } from '../../lib/backend';
import { prepareImage } from '../../lib/images';
import { Field, IconButton, Markdown, NumberInput, Segmented, Spinner, TextArea, useToast } from '../../ui';
import type { MediaItem } from './media';
import s from './stage.module.css';

/* ---------- Markdown text with write / preview ---------- */

export function MarkdownField({
  label,
  value,
  onChange,
  placeholder,
  hint,
  rows = 5,
  tokens,
}: {
  label: ReactNode;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: ReactNode;
  rows?: number;
  tokens?: boolean;
}) {
  const [mode, setMode] = useState<'write' | 'preview'>('write');
  return (
    <Field
      label={label}
      aside={<Segmented value={mode} onChange={setMode} options={[{ value: 'write', label: 'Write' }, { value: 'preview', label: 'Preview' }]} />}
      hint={
        hint ?? (
          <span className={s.mdHelp}>
            <code>**bold**</code> <code>*italic*</code> <code>- list</code> <code>[link](https://…)</code>
            {tokens && (
              <>
                {' '}
                · Tokens: <code>{'{player}'}</code> <code>{'{solved}'}</code> <code>{'{total}'}</code> <code>{'{remaining}'}</code>{' '}
                <code>{'{percent}'}</code> <code>{'{number}'}</code>
              </>
            )}
          </span>
        )
      }
    >
      {mode === 'write' ? (
        <TextArea value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} rows={rows} />
      ) : (
        <div className={s.mdPreview}>{value.trim() ? <Markdown text={value} /> : <span className={s.muted}>Nothing to preview.</span>}</div>
      )}
    </Field>
  );
}

/* ---------- Photos ---------- */

export function ImageListEditor({
  images,
  onChange,
  max = 30,
  captions = true,
}: {
  images: MediaItem[];
  onChange: (images: MediaItem[]) => void;
  max?: number;
  captions?: boolean;
}) {
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);
  const [over, setOver] = useState(false);
  const latest = useRef(images);
  latest.current = images;

  const addFiles = async (files: FileList | File[]) => {
    const list = [...files].filter((f) => f.type.startsWith('image/')).slice(0, Math.max(0, max - images.length));
    if (!list.length) return;
    setUploading((n) => n + list.length);
    for (const file of list) {
      try {
        const prepared = await prepareImage(file);
        const [path, thumb] = await Promise.all([
          backend().media.upload(prepared.full, 'jpg'),
          backend().media.upload(prepared.thumb, 'jpg'),
        ]);
        latest.current = [...latest.current, { path, thumb, caption: '', w: prepared.width, h: prepared.height }];
        onChange(latest.current);
      } catch (err) {
        toast({ title: `Couldn’t upload ${file.name}`, body: (err as Error).message, tone: 'error' });
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const move = (i: number, d: number) => {
    const next = images.slice();
    const [it] = next.splice(i, 1);
    next.splice(Math.max(0, Math.min(next.length, i + d)), 0, it);
    onChange(next);
  };

  return (
    <div>
      <div
        className={[s.drop, over && s.over].filter(Boolean).join(' ')}
        role="button"
        tabIndex={0}
        onClick={() => fileInput.current?.click()}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && fileInput.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void addFiles(e.dataTransfer.files);
        }}
      >
        <ImagePlus />
        <div>
          <strong>Add photos</strong> — drop them here or click to choose
        </div>
        <div className={s.muted}>Resized to 3600px and stripped of location data before upload.</div>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) void addFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>
      {(images.length > 0 || uploading > 0) && (
        <div className={s.thumbs}>
          {images.map((img, i) => (
            <div key={img.path} className={s.thumb}>
              <span className={s.thumbIndex}>{i + 1}</span>
              <img src={mediaUrl(img.thumb ?? img.path)} alt="" loading="lazy" />
              <div className={s.thumbBar}>
                {captions ? (
                  <input
                    value={img.caption ?? ''}
                    placeholder={`Photo ${i + 1}`}
                    aria-label={`Caption for photo ${i + 1}`}
                    onChange={(e) => onChange(images.map((x, j) => (j === i ? { ...x, caption: e.target.value } : x)))}
                  />
                ) : (
                  <span style={{ flex: 1 }} />
                )}
                <IconButton size="sm" label="Move earlier" icon={<ArrowLeft />} disabled={i === 0} onClick={() => move(i, -1)} />
                <IconButton size="sm" label="Move later" icon={<ArrowRight />} disabled={i === images.length - 1} onClick={() => move(i, 1)} />
                <IconButton size="sm" label="Remove photo" variant="dangerGhost" icon={<Trash2 />} onClick={() => onChange(images.filter((_, j) => j !== i))} />
              </div>
            </div>
          ))}
          {Array.from({ length: uploading }, (_, i) => (
            <div key={`u${i}`} className={s.thumb}>
              <div className={s.uploading}>
                <Spinner />
              </div>
              <div className={s.thumbBar}>
                <span className={s.muted} style={{ padding: '6px' }}>
                  Uploading…
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- Chips (accepted answers) ---------- */

export function ChipsInput({ values, onChange, placeholder }: { values: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [draft, setDraft] = useState('');
  const commit = () => {
    const v = draft.trim();
    if (v && !values.includes(v)) onChange([...values, v]);
    setDraft('');
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',' || e.key === 'Tab') {
      if (draft.trim()) {
        e.preventDefault();
        commit();
      }
    } else if (e.key === 'Backspace' && !draft && values.length) {
      onChange(values.slice(0, -1));
    }
  };
  return (
    <div className={s.chips}>
      {values.map((v) => (
        <span key={v} className={s.chip}>
          <span>{v}</span>
          <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((x) => x !== v))}>
            <X />
          </button>
        </span>
      ))}
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKey}
        onBlur={commit}
        placeholder={values.length ? 'Add another…' : placeholder}
        spellCheck={false}
        autoComplete="off"
      />
    </div>
  );
}

/* ---------- Attempt limit ---------- */

export function AttemptLimitField({ value, onChange, hint }: { value: number | null | undefined; onChange: (v: number | null) => void; hint?: string }) {
  return (
    <Field
      label="Guesses per minute"
      hint={hint ?? 'Caps brute-force guessing. Leave blank to use the default from Settings. 0 = unlimited.'}
    >
      <NumberInput integer min={0} value={value ?? null} onChange={onChange} placeholder="Default" suffix="/ min" />
    </Field>
  );
}

/* ---------- Display bits ---------- */

export function Callout({ tone = 'info', children }: { tone?: 'info' | 'good' | 'bad' | 'warn'; children: ReactNode }) {
  const icon = tone === 'good' ? <CircleCheck /> : tone === 'bad' || tone === 'warn' ? <TriangleAlert /> : <Info />;
  return (
    <div className={[s.callout, tone !== 'info' && s[tone]].filter(Boolean).join(' ')}>
      {icon}
      <div>{children}</div>
    </div>
  );
}

export function Stats({ children }: { children: ReactNode }) {
  return <div className={s.stats}>{children}</div>;
}

export function Stat({ label, value, sub }: { label: ReactNode; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className={s.stat}>
      <div className={s.statLabel}>{label}</div>
      <div className={s.statValue}>{value}</div>
      {sub && <div className={s.statSub}>{sub}</div>}
    </div>
  );
}

export const editorStyles = s;

/* ---------- Documents (PDFs) ---------- */

export interface DocumentRef {
  path: string;
  name: string;
}

/** Upload one PDF (a rulebook, a menu, a manual…). Stored like photos: random name, public by URL. */
export function DocumentField({ value, onChange, label = 'Document (PDF)', hint }: { value: DocumentRef | null | undefined; onChange: (v: DocumentRef | null) => void; label?: string; hint?: string }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const upload = async (file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) return toast({ title: 'That isn’t a PDF', tone: 'error' });
    if (file.size > 50 * 1024 * 1024) return toast({ title: 'That PDF is over 50 MB', tone: 'error' });
    setBusy(true);
    try {
      const path = await backend().media.upload(file, 'pdf');
      onChange({ path, name: file.name });
    } catch (err) {
      toast({ title: 'Couldn’t upload the PDF', body: (err as Error).message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Field label={label} hint={hint ?? 'Players can open it from the stage. Max 50 MB.'}>
      {value?.path ? (
        <div className={s.docRow}>
          <a href={mediaUrl(value.path)} target="_blank" rel="noreferrer">
            📄 {value.name || 'document.pdf'}
          </a>
          <IconButton size="sm" label="Remove document" variant="dangerGhost" icon={<Trash2 />} onClick={() => onChange(null)} />
        </div>
      ) : (
        <div className={s.drop} role="button" tabIndex={0} onClick={() => input.current?.click()} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}>
          {busy ? <Spinner /> : <ImagePlus />}
          <div>
            <strong>Add a PDF</strong> — click to choose
          </div>
          <input ref={input} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => (e.target.files?.[0] && void upload(e.target.files[0]), (e.target.value = ''))} />
        </div>
      )}
    </Field>
  );
}
