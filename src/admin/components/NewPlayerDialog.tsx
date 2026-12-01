import { Dices, Egg } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button, Dialog, Field, Input, Select, Stack, Switch } from '../../ui';
import { adminApi, campaignName, useDashboard, useGmMutation, type TeamSummary } from '../api';
import { playerLink } from './ActivityFeed';
import { DuckKeyDialog } from './DuckKey';

export function randomKey(len = 7): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join('');
}

/** A key field with "Random" and "From ducks" helpers. */
export function KeyInput({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  const [ducks, setDucks] = useState(false);
  return (
    <>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 160px' }}>
          <Input value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} mono placeholder="PGRYYGPBOW" spellCheck={false} autoComplete="off" autoFocus={autoFocus} />
        </div>
        <Button icon={<Egg />} onClick={() => setDucks(true)}>
          From ducks
        </Button>
        <Button icon={<Dices />} onClick={() => onChange(randomKey())}>
          Random
        </Button>
      </div>
      <DuckKeyDialog open={ducks} onOpenChange={setDucks} onUse={onChange} />
    </>
  );
}

const NEW_TEAM = '__new__';

export function NewPlayerDialog({
  open,
  onOpenChange,
  teams,
  initialTeam,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  teams: TeamSummary[];
  initialTeam?: string | null;
}) {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [touched, setTouched] = useState(false);
  const [key, setKey] = useState('');
  const [team, setTeam] = useState<string>(NEW_TEAM);
  const [teamName, setTeamName] = useState('');
  const [isTest, setIsTest] = useState(false);
  const dash = useDashboard();
  const [campaignId, setCampaignId] = useState('');
  const create = useGmMutation(adminApi.createPlayer, { success: (p) => `${p.displayName} can sign in now` });

  useEffect(() => {
    if (open) {
      setName('');
      setUsername('');
      setTouched(false);
      setKey('');
      setTeam(initialTeam ?? NEW_TEAM);
      setTeamName('');
      setIsTest(false);
      setCampaignId(dash.data?.campaign.id ?? '');
    }
  }, [open, initialTeam, dash.data?.campaign.id]);

  const suggested = name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 32);
  const user = touched ? username : suggested;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="New player"
      description="They sign in with their own username and key. Teammates share progress: whoever solves a challenge solves it for the whole team."
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            variant="primary"
            loading={create.isPending}
            disabled={!user || key.replace(/[^a-z0-9]/gi, '').length < 3}
            onClick={() =>
              create.mutate([user, name || user, key, team === NEW_TEAM ? null : team, team === NEW_TEAM ? teamName || name || user : undefined, isTest, team === NEW_TEAM ? campaignId || null : null], {
                onSuccess: (p) => {
                  onOpenChange(false);
                  navigate(playerLink(p.id));
                },
              })
            }
          >
            Create player
          </Button>
        </>
      }
    >
      <Stack gap={14}>
        <Field label="Name" hint="Shown in the game and in tokens like {player} and {teammate}.">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Sam" autoFocus />
        </Field>
        <Field label="Username" hint="Lowercase letters, numbers, dots or dashes.">
          <Input
            value={user}
            onChange={(e) => {
              setTouched(true);
              setUsername(e.target.value.toLowerCase());
            }}
            placeholder="sam"
            autoCapitalize="none"
            spellCheck={false}
          />
        </Field>
        <Field label="Key" hint="Their password. Capitals, spaces and dashes are ignored, so “pgr yyg-p” works for PGRYYGP.">
          <KeyInput value={key} onChange={setKey} />
        </Field>
        <Field label="Team">
          <Select value={team} onChange={(e) => setTeam(e.target.value)}>
            <option value={NEW_TEAM}>New team…</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.isTest ? ' (playtest)' : ''}
                {(dash.data?.campaigns.length ?? 0) > 1 ? ` · ${campaignName(dash.data!, t.campaignId)}` : ''} · {t.memberIds.length} player{t.memberIds.length === 1 ? '' : 's'}
              </option>
            ))}
          </Select>
        </Field>
        {team === NEW_TEAM && (
          <>
            <Field label="Team name">
              <Input value={teamName} onChange={(e) => setTeamName(e.target.value)} placeholder={name ? `${name}’s team` : 'Sam & Jess'} />
            </Field>
            {(dash.data?.campaigns.length ?? 0) > 1 && (
              <Field label="Puzzle" hint="Which puzzle the new team plays.">
                <Select value={campaignId} onChange={(e) => setCampaignId(e.target.value)}>
                  {dash.data?.campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Switch checked={isTest} onCheckedChange={setIsTest} label="Playtest team" hint="For trial runs. Kept out of “everyone” messages and real stats; easy to reset." />
          </>
        )}
      </Stack>
    </Dialog>
  );
}
