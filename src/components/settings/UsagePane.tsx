import { useState } from "react";
import { botStore, prefs } from "../../lib/app";
import { useCollection } from "../../lib/db";
import { useStore } from "../../lib/store";
import { dayOf, usage, type UsageDay } from "../../lib/usage";
import { Select } from "../ui/Controls";
import { Card, Row, Section } from "./parts";

const tokens = (n: number) => Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
const money = (n: number) => (n > 0 && n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`);
const sum = (days: UsageDay[], of: (d: UsageDay) => number) => days.reduce((n, d) => n + of(d), 0);
const total = (d: UsageDay) => d.input + d.output;

/** What the Bots really used, from what each call to the model reported. */
export function UsagePane() {
  const all = useCollection(usage);
  const bots = useStore(botStore, (s) => s.bots);
  const replyWith = useStore(prefs, (s) => s.replyWith);
  const [span, setSpan] = useState("30");
  const days = Array.from({ length: Number(span) }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (Number(span) - 1 - i));
    return dayOf(d);
  });
  const shown = all.filter((d) => d.day >= days[0]);
  const priced = shown.some((d) => d.cost !== undefined);
  const unpriced = shown.some((d) => d.cost === undefined);
  const groups = (of: (d: UsageDay) => string) =>
    [...new Set(shown.map(of))]
      .map((id) => ({ id, list: shown.filter((d) => of(d) === id) }))
      .sort((a, b) => sum(b.list, total) - sum(a.list, total));

  if (!all.length)
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center gap-0.5 px-8 text-center">
        <span className="text-x15">No usage yet</span>
        <span className="text-x14 text-ink-secondary">What your Bots use shows here after their first reply</span>
      </div>
    );

  const line = (list: UsageDay[]) => {
    const cost = list.some((d) => d.cost !== undefined) ? money(sum(list, (d) => d.cost ?? 0)) : null;
    return (
      <span className="flex flex-col items-end tabular-nums">
        <span className="text-x14">{cost ?? `${tokens(sum(list, total))} tokens`}</span>
        {cost && <span className="text-x13 text-ink-tertiary">{tokens(sum(list, total))} tokens</span>}
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-7 px-8 pt-5 pb-10">
      <Section
        title="All Bots"
        action={
          <Select
            label="Period"
            value={span}
            onChange={setSpan}
            options={[
              { value: "7", label: "Last 7 days" },
              { value: "30", label: "Last 30 days" },
            ]}
          />
        }
        footer={
          replyWith === "openrouter"
            ? "Cost is what OpenRouter charged for each call."
            : replyWith === "api-key"
              ? "Cost is worked out from Anthropic's prices for each model."
              : "Replies with your Claude plan count toward its limits, which Claude shows in its own settings."
        }
      >
        <Card className="p-4">
          <div className="flex gap-8">
            {priced && <Figure value={money(sum(shown, (d) => d.cost ?? 0))} label={unpriced ? "Cost, where it is known" : "Cost"} />}
            <Figure value={tokens(sum(shown, total))} label="Tokens" />
            <Figure value={String(sum(shown, (d) => d.requests))} label="Calls to the model" />
          </div>
          <DayChart
            title={priced ? "Cost per day" : "Tokens per day"}
            format={priced ? money : tokens}
            days={days.map((day) => {
              const list = shown.filter((d) => d.day === day);
              return { day, value: sum(list, priced ? (d) => d.cost ?? 0 : total), tokens: sum(list, total) };
            })}
          />
        </Card>
      </Section>
      <Section title="By Bot">
        <Card>
          {groups((d) => d.botId).map((g) => (
            <Row key={g.id} label={bots.find((b) => b.id === g.id)?.name ?? "Deleted Bot"}>
              {line(g.list)}
            </Row>
          ))}
        </Card>
      </Section>
      <Section title="By model">
        <Card>
          {groups((d) => d.model).map((g) => (
            <Row key={g.id} label={g.id} hint={`${Math.round((sum(g.list, (d) => d.cached) / Math.max(1, sum(g.list, (d) => d.input))) * 100)}% of the input came from cache`}>
              {line(g.list)}
            </Row>
          ))}
        </Card>
      </Section>
    </div>
  );
}

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <div className="text-x22 leading-7">{value}</div>
      <div className="text-x13 text-ink-secondary">{label}</div>
    </div>
  );
}

const day = (d: string, options: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00`).toLocaleDateString(undefined, options);

function DayChart({ title, format, days }: { title: string; format: (n: number) => string; days: { day: string; value: number; tokens: number }[] }) {
  const [at, setAt] = useState<number | null>(null);
  const max = Math.max(...days.map((d) => d.value)) || 1;
  const on = at === null ? null : days[at];
  return (
    <figure className="m-0 mt-5">
      <figcaption className="flex h-5 items-center justify-between text-x13 text-ink-secondary">
        <span>{on ? day(on.day, { weekday: "short", day: "numeric", month: "short" }) : title}</span>
        <span className="tabular-nums">{on ? `${format(on.value)}${format === money ? ` · ${tokens(on.tokens)} tokens` : ""}` : `Highest: ${format(max)}`}</span>
      </figcaption>
      <div className="mt-2 flex h-28 items-stretch border-b border-border-2" onMouseLeave={() => setAt(null)}>
        {days.map((d, i) => (
          <div
            key={d.day}
            tabIndex={0}
            aria-label={`${d.day}: ${format(d.value)}`}
            onMouseEnter={() => setAt(i)}
            onFocus={() => setAt(i)}
            onBlur={() => setAt(null)}
            className="flex min-w-0 flex-1 items-end justify-center px-px outline-none"
          >
            <div
              className={`w-full max-w-6 rounded-t-[4px] bg-accent transition-opacity ${at !== null && at !== i ? "opacity-40" : ""}`}
              style={{ height: d.value ? `max(2px, ${(d.value / max) * 100}%)` : 0 }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-x13 text-ink-tertiary">
        <span>{day(days[0].day, { day: "numeric", month: "short" })}</span>
        <span>Today</span>
      </div>
    </figure>
  );
}
