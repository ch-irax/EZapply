import { useState, type ReactNode } from "react"
import { newId } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input, Textarea } from "@/components/ui/input"

export function TagEditor({
  label,
  values,
  onChange,
  placeholder,
}: {
  label: string
  values: string[]
  onChange: (values: string[]) => void
  placeholder: string
}) {
  const [draft, setDraft] = useState("")

  function add() {
    const next = draft.trim()
    if (!next || values.some((value) => value.toLowerCase() === next.toLowerCase())) return
    onChange([...values, next])
    setDraft("")
  }

  return (
    <div>
      <p className="text-sm font-medium">{label}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {values.length === 0 ? <span className="text-sm text-muted-foreground">Nothing added yet.</span> : null}
        {values.map((value) => (
          <button key={value} type="button" className="rounded-md bg-muted px-2 py-1 text-sm" onClick={() => onChange(values.filter((item) => item !== value))}>
            {value} <span className="sr-only">Remove</span>
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <Input
          value={draft}
          placeholder={placeholder}
          aria-label={label}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault()
              add()
            }
          }}
        />
        <Button type="button" variant="secondary" onClick={add}>
          Add
        </Button>
      </div>
    </div>
  )
}

export function ObjectListEditor<T extends { id: string }>({
  items,
  onChange,
  blank,
  addLabel,
  fields,
}: {
  items: T[]
  onChange: (items: T[]) => void
  blank: () => Omit<T, "id">
  addLabel: string
  fields: { key: keyof T & string; label: string; multiline?: boolean }[]
}) {
  return (
    <div className="space-y-3">
      {items.length === 0 ? <p className="text-sm text-muted-foreground">Nothing added yet.</p> : null}
      {items.map((item, index) => (
        <div key={item.id} className="rounded-lg border border-border p-3">
          <div className="grid gap-3 md:grid-cols-2">
            {fields.map((field) => (
              <label key={field.key} className={field.multiline ? "md:col-span-2" : ""}>
                <span className="text-xs text-muted-foreground">{field.label}</span>
                {field.multiline ? (
                  <Textarea
                    className="mt-1"
                    value={String(item[field.key] ?? "")}
                    onChange={(event) => update(index, field.key, event.target.value)}
                  />
                ) : (
                  <Input className="mt-1" value={String(item[field.key] ?? "")} onChange={(event) => update(index, field.key, event.target.value)} />
                )}
              </label>
            ))}
          </div>
          <Button type="button" variant="ghost" className="mt-2" onClick={() => onChange(items.filter((_, itemIndex) => itemIndex !== index))}>
            Remove
          </Button>
        </div>
      ))}
      <Button type="button" variant="secondary" onClick={() => onChange([...items, { id: newId(), ...blank() } as T])}>
        Add {addLabel}
      </Button>
    </div>
  )

  function update(index: number, key: keyof T & string, value: string) {
    onChange(items.map((item, itemIndex) => (itemIndex === index ? { ...item, [key]: value } : item)))
  }
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="font-display text-2xl">{title}</h2>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  )
}
