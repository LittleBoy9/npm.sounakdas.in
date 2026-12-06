import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from 'onyxkit'
// Static, pre-built Tailwind output for exactly these components, scoped under
// .onyx-demo (regenerate with `node scripts/onyx-demo-css.mjs`). The site itself
// doesn't use Tailwind.
import './onyxkit-playground.tailwind.css'
import './onyxkit-playground.css'

/**
 * Live onyxkit demo for the "add Tailwind CSS components to React" post: real
 * onyxkit components themed the way the article recommends, by overriding
 * --onyx-* variables and toggling data-theme="light" on a wrapper element.
 */

const accents = [
  { name: 'Iris (default)', value: '#7b6bf7' },
  { name: 'npm red', value: '#cb3837' },
  { name: 'Emerald', value: '#059669' },
  { name: 'Orange', value: '#c2410c' },
  { name: 'Sky', value: '#0284c7' },
]

const DEFAULTS = { accent: accents[0].value, radius: 6, mode: 'dark' as Mode }

type Mode = 'dark' | 'light'
type Theme = { accent: string; radius: number; mode: Mode }

/** The variables written on the wrapper. --onyx-radius-lg (cards, dialog) follows the control radius. */
function themeVars({ accent, radius }: Theme): Record<string, string> {
  return {
    '--onyx-accent': accent,
    '--onyx-radius': `${radius}px`,
    '--onyx-radius-lg': `${radius + 4}px`,
  }
}

/**
 * Dialog portals to <body>, outside the themed wrapper, so it would fall back to
 * the default tokens (the article's caveat). This invisible child finds the
 * portal's root element and copies the same data-theme and variables onto it.
 */
function DialogTheme({ theme }: { theme: Theme }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const root = ref.current?.closest<HTMLElement>('[data-slot="base"]')
    if (!root) return
    if (theme.mode === 'light') root.dataset.theme = 'light'
    else delete root.dataset.theme
    for (const [name, value] of Object.entries(themeVars(theme))) root.style.setProperty(name, value)
  }, [theme])
  return <span ref={ref} hidden />
}

export default function OnyxkitPlayground() {
  const [accent, setAccent] = useState(DEFAULTS.accent)
  const [radius, setRadius] = useState(DEFAULTS.radius)
  const [mode, setMode] = useState<Mode>(DEFAULTS.mode)
  const [email, setEmail] = useState('')
  const [invited, setInvited] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleted, setDeleted] = useState(false)

  const theme: Theme = { accent, radius, mode }
  const vars = themeVars(theme)
  const isDefault = accent === DEFAULTS.accent && radius === DEFAULTS.radius && mode === DEFAULTS.mode
  const closeDialog = () => setDialogOpen(false)

  const reset = () => {
    setAccent(DEFAULTS.accent)
    setRadius(DEFAULTS.radius)
    setMode(DEFAULTS.mode)
  }

  return (
    <div className="oxp-demo">
      <div className="oxp-controls">
        <fieldset className="oxp-group">
          <legend className="oxp-legend">--onyx-accent</legend>
          <div className="oxp-swatches">
            {accents.map((a) => (
              <label key={a.value} className="oxp-swatch" title={a.name} style={{ '--sw': a.value } as CSSProperties}>
                <input
                  type="radio"
                  name="oxp-accent"
                  value={a.value}
                  checked={accent === a.value}
                  onChange={() => setAccent(a.value)}
                />
                <span className="oxp-swatch-dot" aria-hidden="true" />
                <span className="oxp-sr">{a.name}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className="oxp-group oxp-radius">
          <span className="oxp-legend">--onyx-radius</span>
          <span className="oxp-radius-row">
            <input
              type="range"
              min={0}
              max={16}
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
            />
            <output>{radius}px</output>
          </span>
        </label>

        <fieldset className="oxp-group">
          <legend className="oxp-legend">data-theme</legend>
          <div className="oxp-segment">
            {(['dark', 'light'] as const).map((m) => (
              <label key={m} className="oxp-segment-item">
                <input type="radio" name="oxp-mode" value={m} checked={mode === m} onChange={() => setMode(m)} />
                <span>{m === 'dark' ? 'Dark (default)' : 'Light'}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <div
        className="onyx-demo oxp-preview"
        data-theme={mode === 'light' ? 'light' : undefined}
        style={vars as CSSProperties}
      >
        <Card>
          <CardHeader
            action={invited ? <Badge variant="secondary">Sent</Badge> : <Badge variant="success">Live</Badge>}
          >
            <CardTitle>Invite your team</CardTitle>
            <CardDescription>They’ll get an email with a sign-in link.</CardDescription>
          </CardHeader>
          <CardContent>
            <Label htmlFor="oxp-email" required>
              Email
            </Label>
            <Input
              id="oxp-email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setInvited(false)
              }}
            />
          </CardContent>
          <CardFooter className="oxp-card-footer">
            <Button
              variant="ghost"
              onClick={() => {
                setEmail('')
                setInvited(false)
              }}
            >
              Cancel
            </Button>
            <Button disabled={!email.includes('@')} onClick={() => setInvited(true)}>
              Send invite
            </Button>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader action={deleted ? <Badge variant="destructive">Deleted</Badge> : undefined}>
            <CardTitle>Project settings</CardTitle>
            <CardDescription>Tabs, switches and a dialog.</CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="notifications">
              <TabsList aria-label="Settings sections">
                <TabsTrigger value="notifications">Notifications</TabsTrigger>
                <TabsTrigger value="badges">Badges</TabsTrigger>
              </TabsList>
              <TabsContent value="notifications" className="oxp-tab">
                <Switch label="Email me when someone joins" defaultChecked />
                <Switch label="Weekly summary" />
              </TabsContent>
              <TabsContent value="badges" className="oxp-tab oxp-badges">
                <Badge>default</Badge>
                <Badge variant="secondary">secondary</Badge>
                <Badge variant="outline">outline</Badge>
                <Badge variant="success">success</Badge>
                <Badge variant="warning">warning</Badge>
                <Badge variant="destructive">destructive</Badge>
              </TabsContent>
            </Tabs>
          </CardContent>
          <CardFooter className="oxp-card-footer">
            <Button variant="destructive" onClick={() => setDialogOpen(true)}>
              Delete project
            </Button>
          </CardFooter>
        </Card>

        <Dialog open={dialogOpen} onClose={closeDialog} classNames={{ base: 'onyx-demo', content: 'oxp-dialog' }}>
          <DialogTheme theme={theme} />
          <DialogHeader>
            <DialogTitle>Delete this project?</DialogTitle>
            <DialogDescription>This can’t be undone. (It’s a demo — nothing is deleted.)</DialogDescription>
          </DialogHeader>
          <DialogFooter className="oxp-dialog-footer">
            <Button variant="outline" onClick={closeDialog}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setDeleted(true)
                closeDialog()
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </Dialog>
      </div>

      <div className="oxp-code">
        <div className="oxp-code-head">
          <span>Applied to the wrapper element</span>
          <button type="button" className="oxp-reset" onClick={reset} disabled={isDefault}>
            Reset
          </button>
        </div>
        <pre>
          <code>
            {`<div${mode === 'light' ? ' data-theme="light"' : ''} style="\n`}
            {Object.entries(vars).map(([k, v]) => (
              <span key={k}>
                {'  '}
                <span className="oxp-code-prop">{k}</span>: <span className="oxp-code-val">{v}</span>;{'\n'}
              </span>
            ))}
            {'">'}
          </code>
        </pre>
      </div>
    </div>
  )
}
