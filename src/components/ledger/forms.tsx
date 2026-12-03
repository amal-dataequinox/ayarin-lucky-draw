import { useContext, useId, useRef, useState, type ReactNode } from "react";
import * as A from "react-aria-components";
import {
  CalendarDate,
  CalendarDateTime,
  Time,
  type ZonedDateTime,
  type DateValue,
  today,
  getLocalTimeZone,
} from "@internationalized/date";
import {
  UploadCloud,
  FileText,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  Minus,
  X,
} from "lucide-react";
import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js";
import { Button, cx, FieldHint, RequiredLabel } from "./core";
export interface TextInputProps extends Omit<
  A.TextFieldProps,
  "children" | "className"
> {
  label: string;
  description?: string;
  error?: string;
  placeholder?: string;
  type?: "text" | "email" | "password" | "url" | "tel";
  multiline?: boolean;
  rows?: number;
  prefix?: ReactNode;
}
export function TextInput({
  label,
  description,
  error,
  placeholder,
  type = "text",
  multiline,
  rows = 4,
  prefix,
  ...props
}: TextInputProps) {
  return (
    <A.TextField
      {...props}
      isInvalid={!!error || props.isInvalid}
      className="ld-field"
    >
      <RequiredLabel required={props.isRequired}>{label}</RequiredLabel>
      {multiline ? (
        <A.TextArea
          className="ld-input"
          placeholder={placeholder}
          rows={rows}
        />
      ) : (
        <div
          className={cx("ld-input-wrap", !!prefix && "ld-input-wrap--prefix")}
        >
          {prefix && <span aria-hidden>{prefix}</span>}
          <A.Input className="ld-input" placeholder={placeholder} type={type} />
        </div>
      )}
      {description && <FieldHint>{description}</FieldHint>}
      <A.FieldError className="ld-field-error">{error}</A.FieldError>
    </A.TextField>
  );
}
export function NumberInput({
  label,
  description,
  ...props
}: Omit<A.NumberFieldProps, "children" | "className"> & {
  label: string;
  description?: string;
}) {
  return (
    <A.NumberField {...props} className="ld-field">
      <A.Label>{label}</A.Label>
      <A.Group className="ld-number-group">
        <A.Button slot="decrement" aria-label={`Decrease ${label}`}>
          <Minus size={14} />
        </A.Button>
        <A.Input className="ld-input" />
        <A.Button slot="increment" aria-label={`Increase ${label}`}>
          +
        </A.Button>
      </A.Group>
      {description && <FieldHint>{description}</FieldHint>}
      <A.FieldError className="ld-field-error" />
    </A.NumberField>
  );
}
export function Checkbox({
  children,
  ...props
}: Omit<A.CheckboxProps, "className">) {
  return (
    <A.Checkbox {...props} className="ld-checkbox">
      {(state) => (
        <>
          <span className="ld-checkbox-box">
            {state.isIndeterminate ? (
              <Minus size={12} />
            ) : state.isSelected ? (
              <Check size={12} />
            ) : null}
          </span>
          <span>
            {typeof children === "function" ? children(state) : children}
          </span>
        </>
      )}
    </A.Checkbox>
  );
}
export function Switch({
  children,
  ...props
}: Omit<A.SwitchProps, "className">) {
  return (
    <A.Switch {...props} className="ld-switch">
      {(state) => (
        <>
          <span className="ld-switch-track">
            <span />
          </span>
          <span>
            {typeof children === "function" ? children(state) : children}
          </span>
        </>
      )}
    </A.Switch>
  );
}
export function RadioGroup({
  label,
  options,
  ...props
}: Omit<A.RadioGroupProps, "children" | "className"> & {
  label: string;
  options: { value: string; label: string; description?: string }[];
}) {
  return (
    <A.RadioGroup {...props} className="ld-field">
      <A.Label>{label}</A.Label>
      {options.map((o) => (
        <A.Radio key={o.value} value={o.value} className="ld-radio">
          <span className="ld-radio-dot" />
          <span>
            {o.label}
            {o.description && <small>{o.description}</small>}
          </span>
        </A.Radio>
      ))}
      <A.FieldError className="ld-field-error" />
    </A.RadioGroup>
  );
}
export type Option = {
  id: string;
  label: string;
  description?: string;
  disabled?: boolean;
};
export interface SelectProps {
  label: string;
  options: Option[];
  value?: string | null;
  onChange?: (value: string) => void;
  placeholder?: string;
  description?: string;
  isDisabled?: boolean;
  isRequired?: boolean;
  error?: string;
  name?: string;
}
export function Select({
  label,
  options,
  value,
  onChange,
  placeholder = "Select an option",
  description,
  error,
  ...props
}: SelectProps) {
  return (
    <A.Select
      {...props}
      className="ld-field"
      selectedKey={value}
      onSelectionChange={(key) => onChange?.(String(key))}
      placeholder={placeholder}
      disabledKeys={options.filter((o) => o.disabled).map((o) => o.id)}
      isInvalid={!!error}
    >
      <RequiredLabel required={props.isRequired}>{label}</RequiredLabel>
      <A.Button className="ld-select-trigger">
        <A.SelectValue>
          {({ selectedText, defaultChildren }) =>
            selectedText || defaultChildren
          }
        </A.SelectValue>
        <ChevronDown size={16} />
      </A.Button>
      {description && <FieldHint>{description}</FieldHint>}
      <A.FieldError className="ld-field-error">{error}</A.FieldError>
      <A.Popover className="ld-popover ld-select-popover">
        <A.ListBox items={options} className="ld-listbox">
          {(o) => (
            <A.ListBoxItem id={o.id} textValue={o.label} className="ld-option">
              <span>
                <A.Text slot="label">{o.label}</A.Text>
                {o.description && (
                  <A.Text slot="description">{o.description}</A.Text>
                )}
              </span>
              <Check className="ld-option-check" size={15} />
            </A.ListBoxItem>
          )}
        </A.ListBox>
      </A.Popover>
    </A.Select>
  );
}
export function SearchableSelect({
  label,
  options,
  value,
  onChange,
  placeholder = "Search options…",
  description,
  error,
  ...props
}: SelectProps) {
  return (
    <A.ComboBox
      {...props}
      className="ld-field"
      defaultItems={options}
      selectedKey={value}
      onSelectionChange={(key) => onChange?.(key == null ? "" : String(key))}
      disabledKeys={options.filter((o) => o.disabled).map((o) => o.id)}
      isInvalid={!!error}
      menuTrigger="focus"
    >
      <RequiredLabel required={props.isRequired}>{label}</RequiredLabel>
      <A.Group className="ld-combo-group">
        <A.Input placeholder={placeholder} />
        <A.Button aria-label={`Show ${label} options`}>
          <ChevronDown size={16} />
        </A.Button>
      </A.Group>
      {description && <FieldHint>{description}</FieldHint>}
      <A.FieldError className="ld-field-error">{error}</A.FieldError>
      <A.Popover className="ld-popover ld-select-popover">
        <A.ListBox
          className="ld-listbox"
          renderEmptyState={() => "No matching options"}
        >
          {(o: Option) => (
            <A.ListBoxItem id={o.id} textValue={o.label} className="ld-option">
              <span>
                <A.Text slot="label">{o.label}</A.Text>
                {o.description && (
                  <A.Text slot="description">{o.description}</A.Text>
                )}
              </span>
              <Check className="ld-option-check" size={15} />
            </A.ListBoxItem>
          )}
        </A.ListBox>
      </A.Popover>
    </A.ComboBox>
  );
}
export function MultiSelect({
  label,
  options,
  value,
  onChange,
  description,
  isDisabled = false,
}: {
  label: string;
  options: Option[];
  value: string[];
  onChange: (v: string[]) => void;
  description?: string;
  isDisabled?: boolean;
}) {
  const [query, setQuery] = useState("");
  return (
    <div className="ld-field">
      <span className="ld-label">{label}</span>
      <A.DialogTrigger>
        <Button
          isDisabled={isDisabled}
          className="ld-multi-trigger"
          aria-label={`${label}: ${value.length} selected`}
        >
          {value.length ? `${value.length} selected` : "Select options"}
          <ChevronDown size={16} />
        </Button>
        <A.Popover className="ld-popover" offset={6}>
          <A.Dialog className="ld-multi-dialog">
            <A.Heading slot="title">{label}</A.Heading>
            <A.SearchField
              className="ld-search-field"
              aria-label={`Search ${label}`}
              value={query}
              onChange={setQuery}
            >
              <A.Input placeholder="Search options…" />
              <A.Button aria-label="Clear search">
                <X size={14} />
              </A.Button>
            </A.SearchField>
            <A.ListBox
              aria-label={label}
              selectionMode="multiple"
              selectionBehavior="toggle"
              escapeKeyBehavior="none"
              className="ld-listbox"
              selectedKeys={new Set(value)}
              onSelectionChange={(keys) =>
                onChange(
                  keys === "all"
                    ? options.map((o) => o.id)
                    : [...keys].map(String),
                )
              }
              disabledKeys={options.filter((o) => o.disabled).map((o) => o.id)}
              renderEmptyState={() => "No matching options"}
              items={options.filter((o) =>
                o.label.toLowerCase().includes(query.toLowerCase()),
              )}
            >
              {(o) => (
                <A.ListBoxItem
                  id={o.id}
                  textValue={o.label}
                  className="ld-option"
                >
                  <span>{o.label}</span>
                  <Check className="ld-option-check" size={15} />
                </A.ListBoxItem>
              )}
            </A.ListBox>
          </A.Dialog>
        </A.Popover>
      </A.DialogTrigger>
      {value.length > 0 && (
        <div className="ld-chips">
          {value.map((v) => (
            <span key={v}>
              {options.find((o) => o.id === v)?.label || v}
              <button
                type="button"
                disabled={isDisabled}
                onClick={() => onChange(value.filter((x) => x !== v))}
                aria-label={`Remove ${options.find((o) => o.id === v)?.label || v}`}
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
      {description && <p className="ld-hint">{description}</p>}
    </div>
  );
}
const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const countryOptions = getCountries()
  .map((c) => ({
    id: c,
    label: `${countryNames.of(c)} (+${getCountryCallingCode(c)})`,
  }))
  .sort((a, b) => a.label.localeCompare(b.label));
export interface PhoneValue {
  country: CountryCode;
  national: string;
  e164: string | null;
  isValid: boolean;
}
export function PhoneInput({
  label = "Phone number",
  value,
  onChange,
  defaultCountry = "IN",
  required = false,
  isDisabled = false,
}: {
  label?: string;
  value?: PhoneValue;
  onChange?: (value: PhoneValue) => void;
  defaultCountry?: CountryCode;
  required?: boolean;
  isDisabled?: boolean;
}) {
  const [local, setLocal] = useState<PhoneValue>({
    country: defaultCountry,
    national: "",
    e164: null,
    isValid: false,
  });
  const [touched, setTouched] = useState(false);
  const id = useId();
  const current = value ?? local;
  function update(country: CountryCode, national: string) {
    const parsed = parsePhoneNumberFromString(national, country);
    const next = {
      country,
      national,
      e164: parsed?.isValid() ? parsed.number : null,
      isValid: parsed?.isValid() ?? false,
    };
    setLocal(next);
    onChange?.(next);
  }
  const invalid =
    touched &&
    ((required && !current.national) ||
      (!!current.national && !current.isValid));
  return (
    <fieldset className="ld-phone" disabled={isDisabled}>
      <legend>
        {label}
        {required ? " *" : ""}
      </legend>
      <div className="ld-phone-grid">
        <SearchableSelect
          label="Country code"
          options={countryOptions}
          value={current.country}
          onChange={(v) => {
            if (v) update(v as CountryCode, current.national);
          }}
          isDisabled={isDisabled}
        />
        <label className="ld-field" htmlFor={id}>
          National number
          <input
            id={id}
            type="tel"
            autoComplete="tel-national"
            inputMode="tel"
            className="ld-input"
            placeholder="98765 43210"
            value={current.national}
            required={required}
            aria-invalid={invalid}
            aria-describedby={`${id}-hint`}
            onBlur={() => setTouched(true)}
            onChange={(e) => update(current.country, e.target.value)}
          />
        </label>
      </div>
      <p id={`${id}-hint`} className={invalid ? "ld-field-error" : "ld-hint"}>
        {invalid
          ? "Enter a valid phone number for the selected country."
          : current.e164
            ? `International format: ${current.e164}`
            : "Select a country and enter the national number."}
      </p>
    </fieldset>
  );
}
function CalendarHeader() {
  return (
    <header className="ld-calendar-header">
      <A.Button slot="previous" className="ld-calendar-nav">
        <ChevronLeft size={16} />
      </A.Button>
      <A.Heading />
      <A.Button slot="next" className="ld-calendar-nav">
        <ChevronRight size={16} />
      </A.Button>
    </header>
  );
}
function CalendarGrid() {
  return (
    <A.CalendarGrid>
      <A.CalendarGridHeader>
        {(day) => <A.CalendarHeaderCell>{day}</A.CalendarHeaderCell>}
      </A.CalendarGridHeader>
      <A.CalendarGridBody>
        {(date) => <A.CalendarCell date={date} className="ld-calendar-cell" />}
      </A.CalendarGridBody>
    </A.CalendarGrid>
  );
}
export function DatePicker<T extends DateValue = DateValue>({
  label,
  description,
  popupTime = false,
  ...props
}: Omit<A.DatePickerProps<T>, "children" | "className"> & {
  popupTime?: boolean;
  label: string;
  description?: string;
}) {
  return (
    <A.DatePicker {...props} className="ld-field">
      <RequiredLabel required={props.isRequired}>{label}</RequiredLabel>
      <A.Group className="ld-date-group">
        <A.DateInput>
          {(segment) => <A.DateSegment segment={segment} />}
        </A.DateInput>
        <A.Button aria-label={`Open ${label} calendar`}>
          <CalendarDays size={17} />
        </A.Button>
      </A.Group>
      {description && <FieldHint>{description}</FieldHint>}
      <A.FieldError className="ld-field-error" />
      <A.Popover className="ld-popover ld-calendar-popover">
        <A.Dialog className="ld-calendar-dialog">
          <A.Calendar className="ld-calendar">
            <CalendarHeader />
            <CalendarGrid />
          </A.Calendar>
          {popupTime && (
            <PopupTimePicker
              hourCycle={props.hourCycle}
              isReadOnly={props.isReadOnly}
            />
          )}
        </A.Dialog>
      </A.Popover>
    </A.DatePicker>
  );
}
function PopupTimePicker({
  hourCycle,
  isReadOnly,
}: {
  hourCycle?: 12 | 24;
  isReadOnly?: boolean;
}) {
  const state = useContext(A.DatePickerStateContext)!;
  const { locale } = A.useLocale();
  const cycle = new Intl.DateTimeFormat(locale, {
    hour: "numeric",
  }).resolvedOptions().hourCycle;
  const twelve = hourCycle
    ? hourCycle === 12
    : cycle === "h11" || cycle === "h12";
  const time = state.timeValue;
  function update(values: { hour?: number; minute?: number; second?: number }) {
    state.setTimeValue((time || new Time()).set(values));
  }
  const options = (count: number, start = 0) =>
    Array.from({ length: count }, (_, i) => ({
      id: String(i + start),
      label: String(i + start).padStart(2, "0"),
    }));
  return (
    <div className="ld-popup-time">
      <div className="ld-popup-time-heading">
        <strong>Time</strong>
        <span className="ld-hint">{twelve ? "12-hour" : "24-hour"}</span>
      </div>
      <div className="ld-popup-time-fields" data-hour-cycle={twelve ? 12 : 24}>
        <Select
          label="Hour"
          options={options(twelve ? 12 : 24, twelve ? 1 : 0)}
          value={
            time ? String(twelve ? time.hour % 12 || 12 : time.hour) : null
          }
          placeholder="hh"
          isDisabled={isReadOnly}
          onChange={(v) =>
            update({
              hour: twelve
                ? (Number(v) % 12) + ((time?.hour ?? 0) >= 12 ? 12 : 0)
                : Number(v),
            })
          }
        />
        <Select
          label="Minute"
          options={options(60)}
          value={time ? String(time.minute) : null}
          placeholder="mm"
          isDisabled={isReadOnly}
          onChange={(v) => update({ minute: Number(v) })}
        />
        {state.granularity === "second" && (
          <Select
            label="Second"
            options={options(60)}
            value={time ? String(time.second) : null}
            placeholder="ss"
            isDisabled={isReadOnly}
            onChange={(v) => update({ second: Number(v) })}
          />
        )}
        {twelve && (
          <Select
            label="Period"
            options={[
              { id: "am", label: "AM" },
              { id: "pm", label: "PM" },
            ]}
            value={(time?.hour ?? 0) >= 12 ? "pm" : "am"}
            isDisabled={isReadOnly}
            onChange={(v) =>
              update({ hour: ((time?.hour ?? 0) % 12) + (v === "pm" ? 12 : 0) })
            }
          />
        )}
      </div>
      <Button variant="primary" size="sm" onPress={() => state.close()}>
        Done
      </Button>
    </div>
  );
}

export interface DateTimePickerProps extends Omit<
  A.DatePickerProps<CalendarDateTime | ZonedDateTime>,
  "children" | "className" | "granularity"
> {
  label: string;
  description?: string;
  granularity?: "minute" | "second";
}
/** Local date/time or an explicit zoned value; never silently converted to UTC. */
export function DateTimePicker({
  granularity = "minute",
  ...props
}: DateTimePickerProps) {
  return (
    <DatePicker
      shouldCloseOnSelect={false}
      {...props}
      granularity={granularity}
      popupTime
    />
  );
}

export interface SliderProps<T extends number | number[] = number> extends Omit<
  A.SliderProps<T>,
  "children" | "className" | "orientation"
> {
  label: string;
  description?: string;
  thumbLabels?: string[];
}
export function Slider<T extends number | number[] = number>({
  label,
  description,
  thumbLabels,
  ...props
}: SliderProps<T>) {
  const hintId = useId();
  return (
    <A.Slider
      {...props}
      orientation="horizontal"
      className="ld-slider"
      aria-describedby={
        [props["aria-describedby"], description ? hintId : undefined]
          .filter(Boolean)
          .join(" ") || undefined
      }
    >
      <div className="ld-slider-heading">
        <A.Label>{label}</A.Label>
        <A.SliderOutput>
          {({ state }) =>
            state.values.map((_, i) => state.getThumbValueLabel(i)).join(" – ")
          }
        </A.SliderOutput>
      </div>
      <A.SliderTrack className="ld-slider-track">
        {({ state }) => (
          <>
            <div className="ld-slider-rail" />
            <A.SliderFill className="ld-slider-fill" />
            {state.values.map((_, index) => (
              <A.SliderThumb
                key={index}
                index={index}
                className="ld-slider-thumb"
                aria-label={
                  thumbLabels?.[index] ||
                  (state.values.length === 1
                    ? undefined
                    : index === 0
                      ? "Minimum"
                      : "Maximum")
                }
              />
            ))}
          </>
        )}
      </A.SliderTrack>
      {description && (
        <p className="ld-hint" id={hintId}>
          {description}
        </p>
      )}
    </A.Slider>
  );
}
export function RangeSlider(props: SliderProps<number[]>) {
  return (
    <Slider
      defaultValue={[props.minValue ?? 0, props.maxValue ?? 100]}
      {...props}
    />
  );
}

export function DateRangePicker({
  label,
  description,
  ...props
}: Omit<A.DateRangePickerProps<DateValue>, "children" | "className"> & {
  label: string;
  description?: string;
}) {
  return (
    <A.DateRangePicker {...props} className="ld-field">
      <RequiredLabel required={props.isRequired}>{label}</RequiredLabel>
      <A.Group className="ld-date-group ld-range-group">
        <A.DateInput slot="start">
          {(segment) => <A.DateSegment segment={segment} />}
        </A.DateInput>
        <span aria-hidden>–</span>
        <A.DateInput slot="end">
          {(segment) => <A.DateSegment segment={segment} />}
        </A.DateInput>
        <A.Button aria-label={`Open ${label} calendar`}>
          <CalendarDays size={17} />
        </A.Button>
      </A.Group>
      {description && <FieldHint>{description}</FieldHint>}
      <A.FieldError className="ld-field-error" />
      <A.Popover className="ld-popover ld-calendar-popover">
        <A.Dialog className="ld-calendar-dialog">
          <A.RangeCalendar className="ld-calendar">
            <CalendarHeader />
            <CalendarGrid />
          </A.RangeCalendar>
        </A.Dialog>
      </A.Popover>
    </A.DateRangePicker>
  );
}
export interface FileDropzoneProps {
  label: string;
  accept?: string;
  onFiles?: (files: File[]) => void;
  maxSizeMB?: number;
  maxFiles?: number;
  isDisabled?: boolean;
}
export function FileDropzone({
  label,
  accept,
  onFiles,
  maxSizeMB = 10,
  maxFiles = 5,
  isDisabled = false,
}: FileDropzoneProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const depth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  function matches(file: File) {
    if (!accept) return true;
    return accept
      .split(",")
      .map((rule) => rule.trim().toLowerCase())
      .filter(Boolean)
      .some((rule) =>
        rule.startsWith(".")
          ? file.name.toLowerCase().endsWith(rule)
          : rule.endsWith("/*")
            ? file.type.toLowerCase().startsWith(rule.slice(0, -1))
            : file.type.toLowerCase() === rule,
      );
  }
  function choose(list: FileList | File[] | null) {
    if (!list || isDisabled) return;
    const incoming = [...list];
    if (!incoming.length) {
      setError("Drop files, not folders.");
      return;
    }
    const invalid = incoming.find((f) => !matches(f));
    if (invalid) {
      setError(`${invalid.name}: unsupported file type. Accepted: ${accept}`);
      return;
    }
    const oversized = incoming.find((f) => f.size > maxSizeMB * 1024 * 1024);
    if (oversized) {
      setError(`${oversized.name} exceeds the ${maxSizeMB} MB limit.`);
      return;
    }
    const next = [...files];
    for (const file of incoming)
      if (
        !next.some(
          (f) =>
            f.name === file.name &&
            f.size === file.size &&
            f.lastModified === file.lastModified,
        )
      )
        next.push(file);
    if (next.length > maxFiles) {
      setError(
        `You can attach up to ${maxFiles} files. Remove a file before adding more.`,
      );
      return;
    }
    setError("");
    setFiles(next);
    onFiles?.(next);
  }
  return (
    <div className="ld-field">
      <label id={`${id}-label`} htmlFor={id}>
        {label}
      </label>
      <div
        className="ld-dropzone"
        role="group"
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-help`}
        data-dragging={dragging || undefined}
        data-disabled={isDisabled || undefined}
        onDragEnter={(e) => {
          if (!e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          depth.current++;
          if (!isDisabled) setDragging(true);
        }}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) {
            e.preventDefault();
            e.dataTransfer.dropEffect = isDisabled ? "none" : "copy";
          }
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          depth.current = Math.max(0, depth.current - 1);
          if (!depth.current) setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          depth.current = 0;
          setDragging(false);
          choose(e.dataTransfer.files);
        }}
      >
        <span className="ld-dropzone-icon">
          <UploadCloud size={24} />
        </span>
        <strong>
          {dragging ? "Release to add files" : "Drag and drop files here"}
        </strong>
        <p>or choose files from your device</p>
        <Button onPress={() => input.current?.click()} isDisabled={isDisabled}>
          Browse files
        </Button>
        <input
          ref={input}
          id={id}
          type="file"
          className="ld-sr-only"
          accept={accept}
          multiple
          disabled={isDisabled}
          onChange={(e) => {
            choose(e.target.files);
            e.target.value = "";
          }}
          aria-describedby={`${id}-help`}
        />
        <p id={`${id}-help`} className="ld-hint">
          {accept || "Any file type"} · Up to {maxFiles} files · {maxSizeMB} MB
          each
        </p>
      </div>
      {error && (
        <p className="ld-field-error" role="alert">
          {error}
        </p>
      )}
      <p className="ld-hint" role="status">
        {files.length
          ? `${files.length} file${files.length === 1 ? "" : "s"} ready. Files remain local until your app uploads them.`
          : "No files selected."}
      </p>
      {files.map((f, i) => (
        <div
          className="ld-dropzone-file"
          key={`${f.name}-${f.lastModified}-${i}`}
        >
          <span className="ld-dropzone-file-icon">
            <FileText size={18} />
          </span>
          <div>
            <strong>{f.name}</strong>
            <small>{Math.max(1, Math.ceil(f.size / 1024))} KB · Ready</small>
          </div>
          <IconRemove
            file={f}
            disabled={isDisabled}
            onRemove={() => {
              const next = files.filter((_, n) => n !== i);
              setFiles(next);
              setError("");
              onFiles?.(next);
            }}
          />
        </div>
      ))}
    </div>
  );
}
function IconRemove({
  file,
  disabled,
  onRemove,
}: {
  file: File;
  disabled: boolean;
  onRemove: () => void;
}) {
  return (
    <Button
      size="sm"
      variant="ghost"
      isDisabled={disabled}
      onPress={onRemove}
      aria-label={`Remove ${file.name}`}
    >
      <X size={14} />
    </Button>
  );
}
/** Backwards-compatible alias with the upgraded drag-and-drop behavior. */
export function FileUpload(props: FileDropzoneProps) {
  return <FileDropzone {...props} />;
}
export { CalendarDate, CalendarDateTime, today, getLocalTimeZone };
