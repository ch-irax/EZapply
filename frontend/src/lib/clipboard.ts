export async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value)
    return
  } catch {
    const area = document.createElement("textarea")
    area.value = value
    area.setAttribute("readonly", "true")
    document.body.appendChild(area)
    area.select()
    document.execCommand("copy")
    area.remove()
  }
}
