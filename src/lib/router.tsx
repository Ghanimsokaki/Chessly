import { useSyncExternalStore, type AnchorHTMLAttributes } from 'react'

const subs = new Set<() => void>()
const notify = () => subs.forEach(f => f())
addEventListener('popstate', notify)

export function go(to: string, replace = false) {
  history[replace ? 'replaceState' : 'pushState'](null, '', to)
  scrollTo(0, 0)
  notify()
}
export const usePath = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => location.pathname)

export function Link({ to, ...rest }: { to: string } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a {...rest} href={to} onClick={e => {
    rest.onClick?.(e)
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return
    e.preventDefault()
    go(to)
  }} />
}
