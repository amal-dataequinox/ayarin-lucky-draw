import { isColorPreset, type ColorPreset } from "./palettes";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type HTMLAttributes,
} from "react";
import * as A from "react-aria-components";
import {
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Info,
  LoaderCircle,
  X,
  CheckCircle2,
  TriangleAlert,
  Search,
} from "lucide-react";
export type Tone = "neutral" | "success" | "warning" | "danger" | "info";
export const cx = (...v: (string | false | undefined)[]) =>
  v.filter(Boolean).join(" ");
export interface ButtonProps extends Omit<A.ButtonProps, "className"> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  className?: string;
}
export function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  className,
  children,
  isDisabled,
  ...props
}: ButtonProps) {
  return (
    <A.Button
      {...props}
      isDisabled={isDisabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        "ld-button",
        `ld-button--${variant}`,
        `ld-button--${size}`,
        className,
      )}
    >
      {(render) => (
        <>
          {loading && <LoaderCircle className="ld-spin" size={16} />}
          {typeof children === "function" ? children(render) : children}
        </>
      )}
    </A.Button>
  );
}
export function IconButton({
  label,
  children,
  ...props
}: ButtonProps & { label: string }) {
  return (
    <Button
      {...props}
      aria-label={label}
      className={cx("ld-icon-button", props.className)}
    >
      {children}
    </Button>
  );
}
export function Badge({
  tone = "neutral",
  children,
  dot = false,
}: {
  tone?: Tone;
  children: ReactNode;
  dot?: boolean;
}) {
  return (
    <span className={`ld-badge ld-tone-${tone}`}>
      {dot && <span className="ld-status-dot" aria-hidden />}
      {children}
    </span>
  );
}
export function Avatar({
  name,
  size = "md",
  src,
}: {
  name: string;
  size?: "sm" | "md" | "lg";
  src?: string;
}) {
  return (
    <span
      className={`ld-avatar ld-avatar--${size}`}
      role="img"
      aria-label={name}
    >
      {src ? (
        <img src={src} alt="" />
      ) : (
        name
          .split(" ")
          .map((n) => n[0])
          .slice(0, 2)
          .join("")
      )}
    </span>
  );
}
export function Card({
  title,
  description,
  action,
  children,
  className,
  ...props
}: HTMLAttributes<HTMLElement> & {
  title?: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <section {...props} className={cx("ld-card", className)}>
      {(title || action) && (
        <header className="ld-card-header">
          <div>
            <h3>{title}</h3>
            {description && <p>{description}</p>}
          </div>
          {action}
        </header>
      )}
      <div className="ld-card-body">{children}</div>
    </section>
  );
}
export function StatCard({
  label,
  value,
  context,
  trend,
}: {
  label: string;
  value: string;
  context?: string;
  trend?: string;
}) {
  return (
    <section className="ld-stat">
      <p>{label}</p>
      <strong>{value}</strong>
      <div>
        {trend && <span className="ld-positive">{trend}</span>}{" "}
        <span>{context}</span>
      </div>
    </section>
  );
}
const toneIcons = {
  neutral: Info,
  info: Info,
  success: CheckCircle2,
  warning: TriangleAlert,
  danger: CircleAlert,
};
export function Alert({
  tone = "info",
  title,
  children,
  onDismiss,
  action,
  banner = false,
}: {
  tone?: Tone;
  title: string;
  children?: ReactNode;
  onDismiss?: () => void;
  action?: ReactNode;
  banner?: boolean;
}) {
  const Icon = toneIcons[tone];
  return (
    <div
      className={cx("ld-alert", `ld-tone-${tone}`, banner && "ld-banner")}
      role={tone === "danger" ? "alert" : "status"}
    >
      <Icon size={18} />
      <div className="ld-alert-content">
        <strong>{title}</strong>
        {children && <div>{children}</div>}
      </div>
      {action}
      {onDismiss && (
        <IconButton
          label={`Dismiss ${title}`}
          variant="ghost"
          size="sm"
          onPress={onDismiss}
        >
          <X size={16} />
        </IconButton>
      )}
    </div>
  );
}
export function Banner(props: Parameters<typeof Alert>[0]) {
  return <Alert {...props} banner />;
}
export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="ld-empty">
      <span className="ld-empty-icon">{icon || <Search size={24} />}</span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
export function Skeleton({
  width = "100%",
  height = 16,
}: {
  width?: string;
  height?: number;
}) {
  return <span className="ld-skeleton" style={{ width, height }} aria-hidden />;
}
export function Progress({ label, value }: { label: string; value?: number }) {
  return (
    <A.ProgressBar
      value={value}
      isIndeterminate={value === undefined}
      className="ld-progress"
    >
      {({ percentage, valueText }) => (
        <>
          <div className="ld-split">
            <A.Label>{label}</A.Label>
            <span>{value === undefined ? "In progress" : valueText}</span>
          </div>
          <div className="ld-progress-track">
            <div
              style={{ width: percentage == null ? "35%" : `${percentage}%` }}
            />
          </div>
        </>
      )}
    </A.ProgressBar>
  );
}
export function Tooltip({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <A.TooltipTrigger delay={350}>
      {children}
      <A.Tooltip className="ld-tooltip" offset={8}>
        {label}
      </A.Tooltip>
    </A.TooltipTrigger>
  );
}
export function Tabs({
  items,
  label,
  defaultSelectedKey,
  onSelectionChange,
}: {
  label: string;
  items: {
    id: string;
    label: string;
    content: ReactNode;
    disabled?: boolean;
  }[];
  defaultSelectedKey?: string;
  onSelectionChange?: (key: A.Key) => void;
}) {
  return (
    <A.Tabs
      className="ld-tabs"
      defaultSelectedKey={defaultSelectedKey}
      onSelectionChange={onSelectionChange}
    >
      <A.TabList aria-label={label}>
        {items.map((i) => (
          <A.Tab key={i.id} id={i.id} isDisabled={i.disabled}>
            {i.label}
          </A.Tab>
        ))}
      </A.TabList>
      {items.map((i) => (
        <A.TabPanel key={i.id} id={i.id}>
          {i.content}
        </A.TabPanel>
      ))}
    </A.Tabs>
  );
}
export function Accordion({
  items,
}: {
  items: { id: string; title: string; content: ReactNode }[];
}) {
  return (
    <A.DisclosureGroup className="ld-accordion">
      {items.map((i) => (
        <A.Disclosure key={i.id} id={i.id}>
          <A.Heading>
            <A.Button slot="trigger">
              {i.title}
              <ChevronDown size={16} />
            </A.Button>
          </A.Heading>
          <A.DisclosurePanel>{i.content}</A.DisclosurePanel>
        </A.Disclosure>
      ))}
    </A.DisclosureGroup>
  );
}
export function Breadcrumbs({
  items,
}: {
  items: { label: string; href?: string }[];
}) {
  return (
    <A.Breadcrumbs className="ld-breadcrumbs">
      {items.map((i, n) => (
        <A.Breadcrumb key={n}>
          {i.href ? (
            <A.Link href={i.href}>{i.label}</A.Link>
          ) : (
            <span>{i.label}</span>
          )}
          {n < items.length - 1 && <ChevronRight size={13} />}
        </A.Breadcrumb>
      ))}
    </A.Breadcrumbs>
  );
}
export function Modal({
  isOpen,
  onOpenChange,
  title,
  description,
  children,
  footer,
  destructive = false,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  destructive?: boolean;
}) {
  return (
    <A.ModalOverlay
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable={!destructive}
      className="ld-modal-overlay"
    >
      <A.Modal className="ld-modal">
        <A.Dialog
          role={destructive ? "alertdialog" : "dialog"}
          className="ld-dialog"
        >
          {({ close }) => (
            <>
              <header className="ld-dialog-header">
                <div>
                  <A.Heading slot="title">{title}</A.Heading>
                  {description && <p>{description}</p>}
                </div>
                <IconButton
                  label="Close dialog"
                  variant="ghost"
                  onPress={close}
                >
                  <X size={19} />
                </IconButton>
              </header>
              <div className="ld-dialog-body">{children}</div>
              {footer && <footer className="ld-dialog-footer">{footer}</footer>}
            </>
          )}
        </A.Dialog>
      </A.Modal>
    </A.ModalOverlay>
  );
}
export function Drawer({
  isOpen,
  onOpenChange,
  title,
  children,
  side = "right",
}: {
  isOpen: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  children: ReactNode;
  side?: "left" | "right";
}) {
  return (
    <A.ModalOverlay
      className={`ld-modal-overlay ld-drawer-overlay ld-drawer-overlay--${side}`}
      isDismissable
      isOpen={isOpen}
      onOpenChange={onOpenChange}
    >
      <A.Modal className="ld-drawer">
        <A.Dialog className="ld-dialog">
          {({ close }) => (
            <>
              <header className="ld-dialog-header">
                <A.Heading slot="title">{title}</A.Heading>
                <IconButton label="Close panel" variant="ghost" onPress={close}>
                  <X size={18} />
                </IconButton>
              </header>
              <div className="ld-drawer-body">{children}</div>
            </>
          )}
        </A.Dialog>
      </A.Modal>
    </A.ModalOverlay>
  );
}
export function Popup({
  trigger,
  title,
  children,
}: {
  trigger: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <A.DialogTrigger>
      {trigger}
      <A.Popover className="ld-popover" offset={8}>
        <A.Dialog className="ld-popup">
          <A.Heading slot="title">{title}</A.Heading>
          {children}
        </A.Dialog>
      </A.Popover>
    </A.DialogTrigger>
  );
}
export function DropdownMenu({
  trigger,
  items,
  onAction,
}: {
  trigger: ReactNode;
  items: {
    id: string;
    label: string;
    icon?: ReactNode;
    danger?: boolean;
    disabled?: boolean;
  }[];
  onAction: (id: string) => void;
}) {
  return (
    <A.MenuTrigger>
      {trigger}
      <A.Popover className="ld-popover" offset={6}>
        <A.Menu
          className="ld-menu"
          onAction={(id) => onAction(String(id))}
          disabledKeys={items.filter((i) => i.disabled).map((i) => i.id)}
        >
          {items.map((i) => (
            <A.MenuItem
              className={cx("ld-menu-item", i.danger && "ld-danger-text")}
              id={i.id}
              key={i.id}
              textValue={i.label}
            >
              {i.icon}
              {i.label}
            </A.MenuItem>
          ))}
        </A.Menu>
      </A.Popover>
    </A.MenuTrigger>
  );
}
export interface ToastMessage {
  id: number;
  title: string;
  description?: string;
  tone?: Tone;
}
const ToastContext = createContext<(message: Omit<ToastMessage, "id">) => void>(
  () => {},
);
export function useToast() {
  return useContext(ToastContext);
}
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const counter = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const add = (m: Omit<ToastMessage, "id">) => {
    const id = ++counter.current;
    setToasts((t) => [...t.slice(-2), { ...m, id }]);
    timers.current.push(
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 8000),
    );
  };
  return (
    <ToastContext.Provider value={add}>
      {children}
      <div className="ld-toasts" role="region" aria-label="Notifications">
        {toasts.map((t) => (
          <Alert
            key={t.id}
            title={t.title}
            tone={t.tone || "success"}
            onDismiss={() => setToasts((s) => s.filter((x) => x.id !== t.id))}
          >
            {t.description}
          </Alert>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
export type Theme = "light" | "dark" | "system";
const ThemeContext = createContext<{
  palette: ColorPreset;
  setPalette: (v: ColorPreset) => void;
  theme: Theme;
  setTheme: (v: Theme) => void;
  density: "comfortable" | "compact";
  setDensity: (v: "comfortable" | "compact") => void;
}>({
  palette: "blue",
  setPalette: () => {},
  theme: "system",
  setTheme: () => {},
  density: "comfortable",
  setDensity: () => {},
});
export const useTheme = () => useContext(ThemeContext);
export function LedgerProvider({
  children,
  defaultTheme = "system",
  defaultPalette = "blue",
}: {
  children: ReactNode;
  defaultTheme?: Theme;
  defaultPalette?: ColorPreset;
}) {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const v = localStorage.getItem("ledger-theme");
      return v === "light" || v === "dark" || v === "system" ? v : defaultTheme;
    } catch {
      return defaultTheme;
    }
  });
  const [palette, setPalette] = useState<ColorPreset>(() => {
    try {
      const saved = localStorage.getItem("ledger-palette");
      return isColorPreset(saved) ? saved : defaultPalette;
    } catch {
      return defaultPalette;
    }
  });
  useEffect(() => {
    document.documentElement.dataset.ledgerPalette = palette;
    try {
      localStorage.setItem("ledger-palette", palette);
    } catch {}
  }, [palette]);
  const [density, setDensity] = useState<"comfortable" | "compact">(
    "comfortable",
  );
  useEffect(() => {
    document.documentElement.dataset.ledgerTheme = theme;
    try {
      localStorage.setItem("ledger-theme", theme);
    } catch {}
  }, [theme]);
  useEffect(() => {
    document.documentElement.dataset.density = density;
  }, [density]);
  return (
    <A.I18nProvider locale="en-US">
      <ThemeContext.Provider
        value={{ theme, setTheme, density, setDensity, palette, setPalette }}
      >
        <ToastProvider>{children}</ToastProvider>
      </ThemeContext.Provider>
    </A.I18nProvider>
  );
}
export function CopyButton({
  text,
  label = "Copy code",
}: {
  text: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <Button
      size="sm"
      variant="ghost"
      onPress={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          timer.current = setTimeout(() => setCopied(false), 2000);
        } catch {
          toast({
            title: "Copy unavailable",
            description: "Select and copy the code manually.",
            tone: "warning",
          });
        }
      }}
    >
      {copied ? (
        <>
          <Check size={14} />
          Copied
        </>
      ) : (
        label
      )}
    </Button>
  );
}
export function CodeBlock({ code }: { code: string }) {
  return (
    <div className="ld-code">
      <CopyButton text={code} />
      <pre tabIndex={0} role="region" aria-label="Code example">
        <code>{code}</code>
      </pre>
    </div>
  );
}
export function FieldHint({ children }: { children: ReactNode }) {
  return (
    <A.Text slot="description" className="ld-hint">
      {children}
    </A.Text>
  );
}
export function RequiredLabel({
  children,
  required,
}: {
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <A.Label>
      {children}
      {required && (
        <span aria-hidden className="ld-required">
          {" "}
          *
        </span>
      )}
    </A.Label>
  );
}
export function useFieldId() {
  return useId();
}
