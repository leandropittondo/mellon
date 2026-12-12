import { ContextMenu } from "@base-ui/react/context-menu";
import { Menu } from "@base-ui/react/menu";
import { PreviewCard } from "@base-ui/react/preview-card";
import {
  AppWindowIcon,
  BellSimpleIcon,
  BellSimpleSlashIcon,
  CopyIcon,
  EyeSlashIcon,
  FolderSimplePlusIcon,
  PushPinIcon,
  PushPinSlashIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { AnimatePresence, motion, Reorder } from "motion/react";
import { useRef, useState } from "react";
import { botStore, ui } from "../lib/app";
import { preview, type Bot } from "../lib/bots";
import { spring } from "../lib/motion";
import { useStore } from "../lib/store";
import { openBotWindow } from "../lib/windows";
import { AccountMenu } from "./AccountMenu";
import { BotAvatar } from "./BotAvatar";
import { Button } from "./ui/Button";
import { Dialog, DialogBody, DialogFooter, DialogHeader } from "./ui/Dialog";
import { toast } from "./ui/Toast";

type Props = {
  bots: Bot[];
  activeId: string;
  onSelect: (id: string) => void;
  previews: Record<string, string | undefined>;
};

// Drag springs for reordering the sidebar.
const REORDER_SPRING = {
  type: "spring",
  stiffness: 360,
  damping: 24,
  mass: 0.75,
} as const;

// Geometry: 88px wide, 54px tiles 4px apart starting at
// y=48, a 54px divider, 28px utility buttons 12px apart and a 44px account
// button 12px above the window edge.
export function Rail({ bots, activeId, onSelect, previews }: Props) {
  const pinned = useStore(botStore, (s) => s.pinned);
  const sections = useStore(botStore, (s) => s.sections);
  const [primary, ...others] = bots;
  const inSection = new Set(sections.flatMap((s) => s.botIds));
  const main = others.filter((b) => !inSection.has(b.id));
  const ordered = [
    ...main.filter((b) => pinned.includes(b.id)),
    ...main.filter((b) => !pinned.includes(b.id)),
  ];
  const [deleting, setDeleting] = useState<Bot | null>(null);

  function reorder(ids: string[]) {
    botStore.set((s) => {
      const byId = new Map(s.bots.map((b) => [b.id, b]));
      const moved = ids.map((id) => byId.get(id)!);
      const rest = s.bots.filter((b) => !ids.includes(b.id));
      return { bots: [rest[0], ...moved, ...rest.slice(1)] };
    });
  }

  const item = (b: Bot, draggable: boolean) => (
    <RailItem
      key={b.id}
      bot={b}
      active={b.id === activeId}
      onSelect={onSelect}
      preview={previews[b.id]}
      draggable={draggable}
      onDelete={() => setDeleting(b)}
      primary={b.id === primary.id}
    />
  );

  return (
    <nav
      className="flex w-[88px] shrink-0 flex-col items-center border-r border-hover bg-sidebar pt-12 pb-3"
      data-tauri-drag-region
    >
      {item(primary, false)}
      <div className="mt-[10px] mb-[16px] h-px w-[54px] bg-active" />
      <div className="flex min-h-0 w-full flex-1 flex-col items-center overflow-y-auto [scrollbar-width:none]">
        <Reorder.Group
          axis="y"
          values={ordered.map((b) => b.id)}
          onReorder={reorder}
          className="flex flex-col gap-1"
          as="div"
        >
          <AnimatePresence initial={false}>
            {ordered.map((b) => item(b, true))}
          </AnimatePresence>
        </Reorder.Group>
        {sections.map((sec) => (
          <div key={sec.id} className="flex flex-col items-center">
            <SectionLabel id={sec.id} name={sec.name} />
            <div className="flex flex-col gap-1">
              {sec.botIds
                .map((id) => bots.find((b) => b.id === id))
                .filter((b): b is Bot => !!b)
                .map((b) => item(b, false))}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 flex flex-col items-center gap-3">
        <IconButton
          label="New bot"
          onClick={() => ui.set({ createBotOpen: true })}
        >
          <PlusGlyph />
        </IconButton>
        <IconButton
          label="Connect apps"
          onClick={() => ui.set({ connectAppsOpen: true, connectForBot: null })}
        >
          <AppsGlyph />
        </IconButton>
        <AccountMenu />
      </div>

      <Dialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        size="sm"
      >
        <DialogHeader title={`Delete ${deleting?.name ?? ""}?`} />
        <DialogBody>
          <p className="m-0 text-center text-x14 text-ink-secondary">
            This deletes the Bot and its conversation. This can't be undone.
          </p>
        </DialogBody>
        <DialogFooter>
          <Button className="flex-1" onClick={() => setDeleting(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            className="flex-1"
            onClick={() => {
              const id = deleting!.id;
              botStore.set((s) => ({
                bots: s.bots.filter((b) => b.id !== id),
                sections: s.sections
                  .map((x) => ({
                    ...x,
                    botIds: x.botIds.filter((b) => b !== id),
                  }))
                  .filter((x) => x.botIds.length),
              }));
              if (id === activeId) onSelect(primary.id);
              setDeleting(null);
              toast("Bot deleted");
            }}
          >
            Delete
          </Button>
        </DialogFooter>
      </Dialog>
    </nav>
  );
}

function SectionLabel({ id, name }: { id: string; name: string }) {
  const [editing, setEditing] = useState(false);
  return (
    <div className="mt-3 mb-1.5 flex w-[64px] flex-col items-center gap-1">
      <div className="h-px w-[54px] bg-active" />
      {editing ? (
        <input
          autoFocus
          defaultValue={name}
          onBlur={(e) => {
            const v = e.target.value.trim() || "Section";
            botStore.set((s) => ({
              sections: s.sections.map((x) =>
                x.id === id ? { ...x, name: v } : x,
              ),
            }));
            setEditing(false);
          }}
          onKeyDown={(e) =>
            (e.key === "Enter" || e.key === "Escape") &&
            (e.target as HTMLInputElement).blur()
          }
          className="w-full rounded bg-elevated px-1 text-center text-[11px] leading-4 text-ink outline-none"
        />
      ) : (
        <button
          onDoubleClick={() => setEditing(true)}
          title="Double-click to rename"
          className="w-full truncate text-[11px] leading-4 text-ink-tertiary"
        >
          {name}
        </button>
      )}
    </div>
  );
}

function RailItem({
  bot,
  active,
  onSelect,
  preview: last,
  draggable,
  onDelete,
  primary,
}: {
  bot: Bot;
  active: boolean;
  onSelect: (id: string) => void;
  preview?: string;
  draggable: boolean;
  onDelete: () => void;
  primary: boolean;
}) {
  const pinned = useStore(botStore, (s) => s.pinned.includes(bot.id));
  const unread = useStore(botStore, (s) => s.unread.includes(bot.id));
  const dragged = useRef(false);

  const select = () => {
    if (dragged.current) return;
    if (unread)
      botStore.set((s) => ({ unread: s.unread.filter((x) => x !== bot.id) }));
    onSelect(bot.id);
  };

  const tile = (
    <PreviewCard.Root>
      <PreviewCard.Trigger
        delay={600}
        closeDelay={80}
        render={
          <motion.button
            aria-label={bot.name}
            onClick={select}
            whileTap={{ scale: 0.94 }}
            transition={spring.snappy}
            className="group relative flex size-[54px] items-center justify-center rounded-agent outline-none"
          />
        }
      >
        {active && (
          <motion.span
            layoutId="rail-active"
            transition={spring.snappy}
            className="absolute inset-0 rounded-agent bg-accent-soft shadow-[inset_0_0_0_1.5px_var(--c-accent-ring)]"
          />
        )}
        <span className="absolute inset-0 rounded-agent transition-colors duration-[var(--duration-fast)] group-hover:bg-hover" />
        {/* The selected avatar reads larger (42px vs 36px).
            It is drawn at the large size and scaled down when not selected:
            WebKit rasterizes a layer at its layout size, so scaling up blurs it. */}
        <motion.span
          className="relative -m-[3px] flex"
          initial={false}
          animate={{ scale: active ? 1 : 36 / 42 }}
          transition={spring.pill}
        >
          <BotAvatar bot={bot} size={42} />
        </motion.span>
        {unread && (
          <span className="chip-pop absolute top-[7px] right-[7px] size-2.5 rounded-full bg-accent shadow-[0_0_0_2px_var(--c-sidebar)]" />
        )}
        {pinned && (
          <span className="absolute right-[5px] bottom-[5px] flex size-4 items-center justify-center rounded-full bg-elevated text-ink-secondary shadow-[var(--shadow-control)]">
            <PushPinIcon size={9} weight="fill" />
          </span>
        )}
      </PreviewCard.Trigger>
      <PreviewCard.Portal>
        <PreviewCard.Positioner
          side="right"
          align="start"
          sideOffset={6}
          className="z-40"
        >
          <PreviewCard.Popup className="popover w-[232px] rounded-[14px] bg-elevated px-3 py-2.5 shadow-[var(--shadow-popover)] outline-none">
            <div className="flex items-center gap-1.5">
              <BotAvatar bot={bot} size={16} follow={false} />
              <span className="truncate text-x14 font-medium text-ink">
                {bot.name}
              </span>
            </div>
            <p className="m-0 mt-1 line-clamp-2 text-x13 leading-[18px] text-ink-secondary">
              {last ? preview(last, 140) : bot.description || "No messages yet"}
            </p>
          </PreviewCard.Popup>
        </PreviewCard.Positioner>
      </PreviewCard.Portal>
    </PreviewCard.Root>
  );

  const toggle = (key: "pinned" | "unread" | "hidden") =>
    botStore.set((s) => ({
      [key]: s[key].includes(bot.id)
        ? s[key].filter((x) => x !== bot.id)
        : [...s[key], bot.id],
    }));

  const menu = (
    <ContextMenu.Root>
      <ContextMenu.Trigger className="flex">{tile}</ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Positioner className="z-50">
          <ContextMenu.Popup className="popover flex w-[220px] flex-col gap-0.5 rounded-[16px] bg-elevated p-[5px] text-x14 leading-5 shadow-[var(--shadow-popover)] outline-none">
            {!primary && (
              <Item
                icon={pinned ? <PushPinSlashIcon /> : <PushPinIcon />}
                label={pinned ? "Unpin" : "Pin"}
                onClick={() => toggle("pinned")}
              />
            )}
            {!primary && (
              <Item
                icon={<FolderSimplePlusIcon />}
                label="Move to new section"
                onClick={() =>
                  botStore.set((s) => ({
                    sections: [
                      ...s.sections
                        .map((x) => ({
                          ...x,
                          botIds: x.botIds.filter((b) => b !== bot.id),
                        }))
                        .filter((x) => x.botIds.length),
                      {
                        id: crypto.randomUUID(),
                        name: "New section",
                        botIds: [bot.id],
                      },
                    ],
                  }))
                }
              />
            )}
            <Item
              icon={unread ? <BellSimpleSlashIcon /> : <BellSimpleIcon />}
              label={unread ? "Mark as read" : "Mark as unread"}
              onClick={() => toggle("unread")}
            />
            <Item
              icon={<AppWindowIcon />}
              label="New window"
              onClick={() => openBotWindow(bot.id, bot.name)}
            />
            <Sep />
            <Item
              icon={<CopyIcon />}
              label="Copy conversation ID"
              onClick={() => {
                navigator.clipboard?.writeText(bot.id);
                toast("Conversation ID copied");
              }}
            />
            {!primary && <Sep />}
            {!primary && (
              <Item
                icon={<EyeSlashIcon />}
                label="Hide from sidebar"
                onClick={() => {
                  toggle("hidden");
                  if (active) onSelect("semi");
                  toast(`${bot.name} hidden`, {
                    action: { label: "Undo", onClick: () => toggle("hidden") },
                  });
                }}
              />
            )}
            {!primary && (
              <Item
                icon={<TrashIcon />}
                label="Delete"
                danger
                onClick={onDelete}
              />
            )}
          </ContextMenu.Popup>
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );

  if (!draggable) return menu;
  return (
    <Reorder.Item
      value={bot.id}
      as="div"
      transition={REORDER_SPRING}
      whileDrag={{ scale: 1.08, zIndex: 10 }}
      initial={{ opacity: 0, scale: 0.6, height: 0 }}
      animate={{ opacity: 1, scale: 1, height: 54 }}
      exit={{ opacity: 0, scale: 0.6, height: 0, transition: { duration: 0.2, ease: [0.4, 0, 1, 1] } }}
      onDragStart={() => (dragged.current = true)}
      onDragEnd={() => setTimeout(() => (dragged.current = false), 0)}
      className="relative"
    >
      {menu}
    </Reorder.Item>
  );
}

function Item({
  icon,
  label,
  onClick,
  danger,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <Menu.Item
      onClick={onClick}
      className={`flex h-8 items-center gap-1.5 rounded-[10px] px-2.5 outline-none data-[highlighted]:bg-hover [&_svg]:size-3.5 ${danger ? "text-danger" : "text-ink [&_svg]:text-icon-secondary"}`}
    >
      {icon}
      {label}
    </Menu.Item>
  );
}

function Sep() {
  return <Menu.Separator className="mx-2 my-1 h-px bg-border-3" />;
}

function IconButton({
  label,
  children,
  onClick,
}: {
  label: string;
  children: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <button
      aria-label={label}
      onClick={onClick}
      className="flex size-7 items-center justify-center rounded-full text-ink-secondary transition-colors duration-[var(--duration-fast)] hover:bg-hover hover:text-ink"
    >
      {children}
    </button>
  );
}

function PlusGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      aria-hidden
    >
      <path d="M8 1.5v13M1.5 8h13" />
    </svg>
  );
}

// Three tiles and a plus: "connect apps".
function AppsGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      aria-hidden
    >
      <rect x="1.65" y="1.65" width="5" height="5" rx="1" />
      <rect x="9.35" y="1.65" width="5" height="5" rx="1" />
      <rect x="1.65" y="9.35" width="5" height="5" rx="1" />
      <path d="M11.85 9.2v5.3M9.2 11.85h5.3" />
    </svg>
  );
}
