import type { FieldSpec, SimulatorCapabilities, TargetSpec } from '../capabilities'

/**
 * Contracts for Sherpa's lightweight practice simulators (one per course).
 * Each is an original, simplified, deterministic browser simulation. None of
 * them runs learner code, contacts a real service or embeds a third-party
 * product: commands and code are interpreted by small allowlisted reducers.
 *
 * Added on exp/all-courses (Member 2). Shared-contract change: needs team review.
 */

/** Every practice simulator speaks the same small action vocabulary. */
export const PRACTICE_ACTION_TYPES = ['set_text', 'run', 'click', 'select'] as const
export type PracticeActionType = (typeof PRACTICE_ACTION_TYPES)[number]
export interface PracticeAction {
  type: PracticeActionType
  target: string
  value?: string
}

const dom = (id: string, label: string): TargetSpec => ({ id, label, kind: 'dom', ghostActions: ['click', 'point'] })
const typed = (id: string, label: string): TargetSpec => ({ id, label, kind: 'dom', ghostActions: ['type', 'click', 'point'] })
const look = (id: string, label: string): TargetSpec => ({ id, label, kind: 'dom', ghostActions: ['point', 'click', 'drag'] })

const bool = (description: string): FieldSpec => ({ type: 'boolean', description })
const num = (description: string, max = 100_000, min = 0): FieldSpec => ({ type: 'number', min, max, description })
const str = (description: string, maxLength = 80): FieldSpec => ({ type: 'string', maxLength, nullable: true, description })
const oneOf = (values: readonly string[], description: string): FieldSpec => ({ type: 'enum', values, description })

const commandFields = {
  lastCommand: str('The last command the learner ran, trimmed'),
  lastCommandOk: bool('The last command ran without an error'),
} as const

function caps(
  id: string,
  label: string,
  targets: TargetSpec[],
  neutralTargets: string[],
  fields: Record<string, FieldSpec>,
): SimulatorCapabilities {
  if (Object.keys(fields).length > 40) throw new Error(`${id}: at most 40 fields`)
  return { id, label, status: 'available', targets, neutralTargets, actions: PRACTICE_ACTION_TYPES, fields }
}

// ───────────────────────── Git (terminal) ─────────────────────────
export const GIT_T = {
  input: 'git.term.input',
  fileNotes: 'git.files.notes',
  fileApp: 'git.files.app',
  editNotes: 'git.files.edit-notes',
  editApp: 'git.files.edit-app',
} as const
export const PRACTICE_GIT_CAPABILITIES = caps(
  'git-sim',
  'Git terminal practice simulator',
  [typed(GIT_T.input, 'Terminal'), dom(GIT_T.fileNotes, 'notes.md'), dom(GIT_T.fileApp, 'app.py'), dom(GIT_T.editNotes, 'Edit notes.md'), dom(GIT_T.editApp, 'Edit app.py')],
  [GIT_T.input, GIT_T.fileNotes, GIT_T.fileApp],
  {
    ...commandFields,
    'repo.initialized': bool('A Git repository exists in the folder'),
    'status.runs': num('Times git status was run'),
    'branch.current': str('Checked-out branch'),
    'branch.count': num('Number of branches', 50),
    'branch.lastCreated': str('Most recently created branch'),
    'staged.count': num('Files staged for the next commit', 50),
    'modified.count': num('Tracked files changed but not staged', 50),
    'untracked.count': num('Untracked files', 50),
    'commit.count': num('Commits on the current branch', 500),
    'commit.total': num('Commits in the repository', 500),
    'lastCommit.hasMessage': bool('The newest commit has a descriptive message (8+ characters)'),
    'lastCommit.branch': str('Branch the newest commit was made on'),
    'log.viewed': bool('git log was run after the newest commit'),
    'diff.viewed': bool('git diff was run while there were changes'),
    'notes.edited': bool('notes.md differs from the last commit'),
    'app.edited': bool('app.py differs from the last commit'),
    'merge.last': str('Branch most recently merged into the current branch'),
    'main.hasFeature': bool('main contains the commit made on the feature branch'),
    'file.open': str('File shown in the viewer'),
  },
)

// ───────────────────────── Linux shell ─────────────────────────
export const LINUX_T = { input: 'linux.term.input', tree: 'linux.tree' } as const
export const LINUX_CAPABILITIES = caps(
  'linux-sim',
  'Linux shell practice simulator',
  [typed(LINUX_T.input, 'Terminal'), look(LINUX_T.tree, 'Files panel')],
  [LINUX_T.input, LINUX_T.tree],
  {
    ...commandFields,
    cwd: str('Current working directory'),
    'cat.lastFile': str('File most recently printed with cat'),
    'ls.runs': num('Times ls was run'),
    'man.lastPage': str('Manual page most recently opened'),
    'dir.archive': bool('~/archive exists'),
    'archive.hasReport': bool('report-final.txt is in ~/archive'),
    'downloads.hasReport': bool('report-final.txt is still in ~/Downloads'),
    'archive.hasNotesBackup': bool('~/archive/notes-backup.txt exists'),
    'documents.hasNotes': bool('~/Documents/notes.txt still exists'),
    'downloads.hasInstaller': bool('~/Downloads/old-installer.sh exists'),
    'cmd.first': str('First program in the last command line'),
    'cmd.last': str('Last program in the last command line (after any pipes)'),
    'pipe.used': bool('The last command used a pipe'),
    'redirect.used': bool('The last command redirected output to a file'),
    'output.lines': num('Lines printed by the last command', 10_000),
    'errorsFile.lines': num('Lines in ~/errors.txt (0 if missing)', 10_000),
  },
)

// ───────────────────────── MATLAB / Octave ─────────────────────────
export const OCTAVE_T = { input: 'octave.cmd.input', workspace: 'octave.workspace', figure: 'octave.figure' } as const
export const PRACTICE_OCTAVE_CAPABILITIES = caps(
  'octave-sim',
  'Numerical computing practice simulator',
  [typed(OCTAVE_T.input, 'Command Window'), look(OCTAVE_T.workspace, 'Workspace'), look(OCTAVE_T.figure, 'Figure')],
  [OCTAVE_T.input, OCTAVE_T.workspace, OCTAVE_T.figure],
  {
    ...commandFields,
    'lastResult.kind': oneOf(['none', 'scalar', 'vector', 'matrix', 'text'], 'Kind of value in ans (set by an expression that is not assigned)'),
    'lastResult.value': { type: 'number', min: -1e12, max: 1e12, nullable: true, description: 'ans, when it is a scalar' },
    'lastResult.length': num('Number of elements in ans', 1_000_000),
    'lastResult.sum': { type: 'number', min: -1e12, max: 1e12, nullable: true, description: 'Sum of the elements of ans' },
    'workspace.count': num('Variables in the workspace', 100),
    'whos.viewed': bool('whos was run'),
    'var.a': { type: 'number', min: -1e12, max: 1e12, nullable: true, description: 'Value of scalar a' },
    'var.b': { type: 'number', min: -1e12, max: 1e12, nullable: true, description: 'Value of scalar b' },
    'var.x.length': num('Elements in x', 1_000_000),
    'var.x.max': { type: 'number', min: -1e12, max: 1e12, nullable: true, description: 'Largest element of x' },
    'var.y.length': num('Elements in y', 1_000_000),
    'var.y.sum': { type: 'number', min: -1e12, max: 1e12, nullable: true, description: 'Sum of y' },
    'matrixA.rows': num('Rows in A', 1000),
    'matrixA.cols': num('Columns in A', 1000),
    'figure.open': bool('A figure window is open'),
    'figure.points': num('Points in the plotted line', 1_000_000),
    'figure.xlabel': str('x-axis label'),
    'figure.ylabel': str('y-axis label'),
    'figure.title': str('Figure title'),
  },
)

// ───────────────────────── Python ─────────────────────────
export const PY_ERRORS = ['none', 'NameError', 'TypeError', 'SyntaxError', 'IndexError', 'ValueError', 'ZeroDivisionError', 'AttributeError'] as const
export const PY_T = { input: 'py.repl.input', vars: 'py.vars' } as const
export const PYTHON_CAPABILITIES = caps(
  'python-sim',
  'Python practice simulator',
  [typed(PY_T.input, 'Python prompt'), look(PY_T.vars, 'Variables panel')],
  [PY_T.input, PY_T.vars],
  {
    ...commandFields,
    lastError: oneOf(PY_ERRORS, 'Error raised by the last line'),
    lastResult: str('repr of the value the last expression produced'),
    lastOutput: str('Text the last line printed'),
    'printed.count': num('Lines printed so far', 10_000),
    'var.name': str('Value of name'),
    'var.age': { type: 'number', min: -1e9, max: 1e9, nullable: true, description: 'Value of age' },
    'var.temps.length': num('Items in temps', 10_000),
    'var.temps.sum': { type: 'number', min: -1e9, max: 1e9, nullable: true, description: 'Sum of temps' },
    'var.temp': { type: 'number', min: -1e9, max: 1e9, nullable: true, description: 'Value of temp' },
    'if.used': bool('The last line was an if statement'),
    'loop.used': bool('The last line was a for loop'),
    'loop.iterations': num('Iterations of the last loop', 10_000),
  },
)

// ───────────────────────── C ─────────────────────────
export const C_T = { editor: 'c.editor', input: 'c.term.input' } as const
export const C_CAPABILITIES = caps(
  'c-sim',
  'C compile-and-run practice simulator',
  [typed(C_T.editor, 'hello.c editor'), typed(C_T.input, 'Terminal')],
  [C_T.editor, C_T.input],
  {
    ...commandFields,
    'build.status': oneOf(['none', 'ok', 'warning', 'error'], 'Result of the last gcc run'),
    'build.errors': num('Errors in the last build', 100),
    'build.warnings': num('Warnings in the last build', 100),
    'build.upToDate': bool('The program was built from the current source'),
    'binary.exists': bool('An executable exists'),
    'run.count': num('Times the program was run', 1000),
    'run.output': str('What the program printed last time'),
    'run.upToDate': bool('The last run used a build of the current source'),
    'source.edited': bool('The source differs from how the lesson started'),
    'source.missingSemicolon': bool('A statement is missing its semicolon'),
    'source.averageType': oneOf(['none', 'int', 'double'], 'Type of the average variable'),
    'source.usesCast': bool('total is cast to double before dividing'),
    'source.formatFloat': bool('printf prints average with %.2f'),
    'source.message': str('The text printf prints in hello.c'),
  },
)

// ───────────────────────── Arduino ─────────────────────────
export const ARD_T = {
  editor: 'ard.editor',
  snipPinMode: 'ard.snippet.pinmode',
  snipOn: 'ard.snippet.on',
  snipOff: 'ard.snippet.off',
  snipSerial: 'ard.snippet.serial-begin',
  snipRead: 'ard.snippet.read',
  snipPrint: 'ard.snippet.print',
  verify: 'ard.verify',
  upload: 'ard.upload',
  serialOpen: 'ard.serial.open',
  pot: 'ard.pot',
  board: 'ard.board',
} as const
export const PRACTICE_ARDUINO_CAPABILITIES = caps(
  'arduino-sim',
  'Arduino practice simulator',
  [
    typed(ARD_T.editor, 'Sketch editor'),
    dom(ARD_T.snipPinMode, 'pinMode snippet'),
    dom(ARD_T.snipOn, 'LED on snippet'),
    dom(ARD_T.snipOff, 'LED off snippet'),
    dom(ARD_T.snipSerial, 'Serial.begin snippet'),
    dom(ARD_T.snipRead, 'analogRead snippet'),
    dom(ARD_T.snipPrint, 'Serial.println snippet'),
    dom(ARD_T.verify, 'Verify'),
    dom(ARD_T.upload, 'Upload'),
    dom(ARD_T.serialOpen, 'Serial Monitor'),
    look(ARD_T.pot, 'Potentiometer knob'),
    look(ARD_T.board, 'Board'),
  ],
  [ARD_T.editor, ARD_T.board],
  {
    'code.pinModeOutput': bool('setup() sets pin 13 as an OUTPUT'),
    'code.ledOn': bool('loop() turns pin 13 HIGH'),
    'code.ledOff': bool('loop() turns pin 13 LOW'),
    'code.delayCount': num('delay() calls in loop()', 100),
    'code.delayMs': num('Shortest delay in loop(), in ms (0 if none)', 100_000),
    'code.serialBegin': bool('setup() starts Serial at 9600 baud'),
    'code.analogRead': bool('loop() reads A0'),
    'code.serialPrint': bool('loop() prints the reading'),
    'verify.status': oneOf(['none', 'ok', 'error'], 'Result of the last Verify'),
    'upload.done': bool('The board runs the current sketch'),
    'upload.count': num('Uploads', 1000),
    'board.blinking': bool('The LED on pin 13 is blinking'),
    'board.blinkMs': num('LED on-time in ms', 100_000),
    'serial.open': bool('Serial Monitor is open'),
    'serial.lines': num('Lines received in the Serial Monitor', 100_000),
    'pot.value': num('Potentiometer reading 0–1023', 1023),
    'pot.moved': bool('The knob was turned after uploading'),
  },
)

// ───────────────────────── KiCad ─────────────────────────
export const KC_T = {
  viewSch: 'kc.view.schematic',
  viewPcb: 'kc.view.pcb',
  addSymbol: 'kc.sch.add-symbol',
  libBattery: 'kc.lib.battery',
  libResistor: 'kc.lib.resistor',
  libLed: 'kc.lib.led',
  wire: 'kc.sch.wire',
  pinBtPos: 'kc.pin.bt1-pos',
  pinBtNeg: 'kc.pin.bt1-neg',
  pinR1: 'kc.pin.r1-1',
  pinR2: 'kc.pin.r1-2',
  pinDA: 'kc.pin.d1-a',
  pinDK: 'kc.pin.d1-k',
  erc: 'kc.sch.erc',
  footprints: 'kc.sch.footprints',
  fpRowR1: 'kc.fp.row-r1',
  fpRowD1: 'kc.fp.row-d1',
  fpR0805: 'kc.fp.opt-r0805',
  fpRTht: 'kc.fp.opt-r-tht',
  fpLed3: 'kc.fp.opt-led3mm',
  fpLed5: 'kc.fp.opt-led5mm',
  fpApply: 'kc.fp.apply',
  pcbUpdate: 'kc.pcb.update',
  ratsA: 'kc.pcb.rats-bt1-r1',
  ratsB: 'kc.pcb.rats-r1-d1',
  ratsC: 'kc.pcb.rats-d1-bt1',
  drc: 'kc.pcb.drc',
} as const
export const KICAD_CAPABILITIES = caps(
  'kicad-sim',
  'Schematic and PCB practice simulator',
  [
    dom(KC_T.viewSch, 'Schematic editor tab'),
    dom(KC_T.viewPcb, 'PCB editor tab'),
    dom(KC_T.addSymbol, 'Add symbol'),
    dom(KC_T.libBattery, 'Battery symbol'),
    dom(KC_T.libResistor, 'Resistor symbol'),
    dom(KC_T.libLed, 'LED symbol'),
    dom(KC_T.wire, 'Wire tool'),
    dom(KC_T.pinBtPos, 'BT1 + pin'),
    dom(KC_T.pinBtNeg, 'BT1 − pin'),
    dom(KC_T.pinR1, 'R1 pin 1'),
    dom(KC_T.pinR2, 'R1 pin 2'),
    dom(KC_T.pinDA, 'D1 anode'),
    dom(KC_T.pinDK, 'D1 cathode'),
    dom(KC_T.erc, 'Electrical rules check'),
    dom(KC_T.footprints, 'Assign footprints'),
    dom(KC_T.fpRowR1, 'R1 row'),
    dom(KC_T.fpRowD1, 'D1 row'),
    dom(KC_T.fpR0805, 'R_0805 footprint'),
    dom(KC_T.fpRTht, 'R_Axial footprint'),
    dom(KC_T.fpLed3, 'LED_D3.0mm footprint'),
    dom(KC_T.fpLed5, 'LED_D5.0mm footprint'),
    dom(KC_T.fpApply, 'Apply footprints'),
    dom(KC_T.pcbUpdate, 'Update PCB from schematic'),
    dom(KC_T.ratsA, 'Ratsnest BT1–R1'),
    dom(KC_T.ratsB, 'Ratsnest R1–D1'),
    dom(KC_T.ratsC, 'Ratsnest D1–BT1'),
    dom(KC_T.drc, 'Design rules check'),
  ],
  // Tabs and tool pickers never count as mistakes: Ecto may point at them to open a step's control.
  [KC_T.viewSch, KC_T.viewPcb, KC_T.addSymbol, KC_T.wire, KC_T.footprints, KC_T.fpRowR1, KC_T.fpRowD1],
  {
    view: oneOf(['schematic', 'pcb'], 'Editor shown'),
    'library.open': bool('The symbol chooser is open'),
    'symbols.count': num('Symbols on the schematic', 50),
    'sym.battery': bool('BT1 is placed'),
    'sym.resistor': bool('R1 is placed'),
    'sym.led': bool('D1 is placed'),
    'wireTool.active': bool('The wire tool is active'),
    'wire.pending': str('Pin a wire is being drawn from'),
    'wire.count': num('Wires on the schematic', 50),
    'net.bt1ToR1': bool('BT1 + is wired to R1'),
    'net.r1ToD1': bool('R1 is wired to the D1 anode'),
    'net.d1ToBt1': bool('D1 cathode is wired to BT1 −'),
    'wire.wrong': num('Wires that do not match the circuit', 50),
    'erc.status': oneOf(['none', 'pass', 'fail'], 'Result of the last ERC'),
    'erc.errors': num('ERC errors', 50),
    'fpDialog.open': bool('Footprint assignment is open'),
    'fp.row': str('Symbol row selected in the footprint dialog'),
    'fp.r1': str('Footprint assigned to R1'),
    'fp.d1': str('Footprint assigned to D1'),
    'fp.applied': bool('Footprints were applied to the schematic'),
    'pcb.updated': bool('The PCB was updated from the schematic'),
    'pcb.traces': num('Routed traces', 50),
    'pcb.unrouted': num('Unrouted connections', 50),
    'drc.status': oneOf(['none', 'pass', 'fail'], 'Result of the last DRC'),
    'drc.errors': num('DRC errors', 50),
  },
)

// ───────────────────────── Web development ─────────────────────────
export const WEB_T = {
  tabHtml: 'web.tab.html',
  tabCss: 'web.tab.css',
  tabJs: 'web.tab.js',
  editor: 'web.editor',
  snippet: 'web.snippet',
  preview: 'web.preview',
  like: 'web.preview.like',
} as const
export const WEB_CAPABILITIES = caps(
  'web-sim',
  'Web page practice simulator',
  [
    dom(WEB_T.tabHtml, 'index.html tab'),
    dom(WEB_T.tabCss, 'style.css tab'),
    dom(WEB_T.tabJs, 'script.js tab'),
    typed(WEB_T.editor, 'Code editor'),
    dom(WEB_T.snippet, 'Insert snippet'),
    look(WEB_T.preview, 'Live preview'),
    dom(WEB_T.like, 'Like button in the preview'),
  ],
  [WEB_T.tabHtml, WEB_T.tabCss, WEB_T.tabJs, WEB_T.editor, WEB_T.snippet, WEB_T.preview],
  {
    tab: oneOf(['html', 'css', 'js'], 'File open in the editor'),
    'html.hasH1': bool('The page has an h1 heading'),
    'html.h1Text': str('Text of the h1'),
    'html.hasParagraph': bool('The page has a paragraph with text'),
    'html.hasLink': bool('The page has a link'),
    'html.linkHref': str('href of the first link', 200),
    'html.hasList': bool('The page has a list with at least two items'),
    'css.h1Color': str('color set for h1'),
    'css.bodyFont': str('font-family set for body'),
    'css.bodyMaxWidth': bool('body has a max-width'),
    'css.cardFlex': bool('.cards uses display: flex'),
    'css.cardGap': bool('.cards has a gap'),
    'js.selectsButton': bool('script.js selects the #like button'),
    'js.listensClick': bool('script.js listens for click on the button'),
    'js.updatesCount': bool('The click handler updates #count'),
    'preview.likeClicks': num('Times Like was clicked in the preview', 10_000),
    'preview.count': num('Number shown in #count', 10_000),
  },
)

// ───────────────────────── Cybersecurity ─────────────────────────
export const SEC_T = {
  viewApp: 'sec.view.app',
  viewCode: 'sec.view.code',
  viewDb: 'sec.view.db',
  viewLogs: 'sec.view.logs',
  user: 'sec.login.user',
  pass: 'sec.login.pass',
  submit: 'sec.login.submit',
  logout: 'sec.logout',
  address: 'sec.addr.input',
  go: 'sec.addr.go',
  fixParam: 'sec.fix.param',
  fixConcat: 'sec.fix.concat',
  fixOwnership: 'sec.fix.ownership',
  fixHash: 'sec.fix.hash',
  fixRateLimit: 'sec.fix.ratelimit',
  guess: 'sec.attack.guess',
} as const
export const SECURITY_CAPABILITIES = caps(
  'security-sim',
  'Web security practice lab',
  [
    dom(SEC_T.viewApp, 'App tab'),
    dom(SEC_T.viewCode, 'Server code tab'),
    dom(SEC_T.viewDb, 'Database tab'),
    dom(SEC_T.viewLogs, 'Query log tab'),
    typed(SEC_T.user, 'Username field'),
    typed(SEC_T.pass, 'Password field'),
    dom(SEC_T.submit, 'Sign in'),
    dom(SEC_T.logout, 'Sign out'),
    typed(SEC_T.address, 'Address bar'),
    dom(SEC_T.go, 'Go'),
    dom(SEC_T.fixParam, 'Use a parameterised query'),
    dom(SEC_T.fixConcat, 'Build the query from strings'),
    dom(SEC_T.fixOwnership, 'Check the invoice owner'),
    dom(SEC_T.fixHash, 'Store password hashes'),
    dom(SEC_T.fixRateLimit, 'Limit sign-in attempts'),
    dom(SEC_T.guess, 'Run the password-guessing script'),
  ],
  [SEC_T.viewApp, SEC_T.viewCode, SEC_T.viewDb, SEC_T.viewLogs, SEC_T.user, SEC_T.pass, SEC_T.address, SEC_T.logout],
  {
    view: oneOf(['app', 'code', 'db', 'logs'], 'Tab shown'),
    'login.attempts': num('Sign-in attempts', 10_000),
    'login.signedInAs': str('User currently signed in'),
    'login.lastFailed': bool('The last sign-in attempt failed'),
    'login.bypassed': bool('The last sign-in succeeded through SQL injection'),
    'login.injectionBlocked': bool('An injection attempt was rejected by the fixed query'),
    'code.queryMode': oneOf(['concat', 'param'], 'How the login query is built'),
    'logs.viewed': bool('The query log was opened'),
    'invoice.viewing': num('Invoice number shown (0 = none)', 100_000),
    'invoice.leak': bool('Showing an invoice that belongs to someone else'),
    'lastStatus': num('HTTP status of the last page', 599),
    'code.ownershipCheck': bool('The invoice route checks the owner'),
    'db.viewed': bool('The users table was opened'),
    'code.passwordStorage': oneOf(['plain', 'hash'], 'How passwords are stored'),
    'code.rateLimit': bool('Sign-in attempts are limited'),
    'guess.ran': bool('The password-guessing script was run'),
    'guess.cracked': bool('The script guessed a password'),
    'guess.blocked': bool('The script was stopped by the rate limit'),
  },
)

// ───────────────────────── Blender ─────────────────────────
export const BL_T = {
  viewport: 'bl.viewport',
  outCube: 'bl.outliner.cube',
  outSphere: 'bl.outliner.sphere',
  outLight: 'bl.outliner.light',
  outCamera: 'bl.outliner.camera',
  addMenu: 'bl.add.menu',
  addSphere: 'bl.add.sphere',
  addCube: 'bl.add.cube',
  tabObject: 'bl.prop.tab-object',
  tabModifiers: 'bl.prop.tab-modifiers',
  tabMaterial: 'bl.prop.tab-material',
  locX: 'bl.prop.loc-x',
  locY: 'bl.prop.loc-y',
  locZ: 'bl.prop.loc-z',
  scale: 'bl.prop.scale',
  addBevel: 'bl.mod.add-bevel',
  segments: 'bl.mod.segments',
  shadeSmooth: 'bl.object.shade-smooth',
  shadeFlat: 'bl.object.shade-flat',
  matNew: 'bl.mat.new',
  swatchRed: 'bl.mat.swatch-red',
  swatchBlue: 'bl.mat.swatch-blue',
  swatchGreen: 'bl.mat.swatch-green',
  swatchOrange: 'bl.mat.swatch-orange',
  render: 'bl.render.image',
  renderClose: 'bl.render.close',
} as const
export const BLENDER_CAPABILITIES = caps(
  'blender-sim',
  '3D modelling practice simulator',
  [
    look(BL_T.viewport, '3D viewport'),
    dom(BL_T.outCube, 'Cube in the Outliner'),
    dom(BL_T.outSphere, 'Sphere in the Outliner'),
    dom(BL_T.outLight, 'Light in the Outliner'),
    dom(BL_T.outCamera, 'Camera in the Outliner'),
    dom(BL_T.addMenu, 'Add menu'),
    dom(BL_T.addSphere, 'Add UV Sphere'),
    dom(BL_T.addCube, 'Add Cube'),
    dom(BL_T.tabObject, 'Object properties'),
    dom(BL_T.tabModifiers, 'Modifier properties'),
    dom(BL_T.tabMaterial, 'Material properties'),
    typed(BL_T.locX, 'Location X'),
    typed(BL_T.locY, 'Location Y'),
    typed(BL_T.locZ, 'Location Z'),
    typed(BL_T.scale, 'Scale'),
    dom(BL_T.addBevel, 'Add Bevel modifier'),
    typed(BL_T.segments, 'Bevel segments'),
    dom(BL_T.shadeSmooth, 'Shade Smooth'),
    dom(BL_T.shadeFlat, 'Shade Flat'),
    dom(BL_T.matNew, 'New material'),
    dom(BL_T.swatchRed, 'Red base colour'),
    dom(BL_T.swatchBlue, 'Blue base colour'),
    dom(BL_T.swatchGreen, 'Green base colour'),
    dom(BL_T.swatchOrange, 'Orange base colour'),
    dom(BL_T.render, 'Render Image'),
    dom(BL_T.renderClose, 'Close render window'),
  ],
  // Selecting objects, switching tabs and opening menus are never mistakes.
  [BL_T.viewport, BL_T.tabObject, BL_T.tabModifiers, BL_T.tabMaterial, BL_T.renderClose, BL_T.addMenu, BL_T.outCube, BL_T.outSphere, BL_T.outLight, BL_T.outCamera],
  {
    selected: str('Selected object'),
    propTab: oneOf(['object', 'modifiers', 'material'], 'Properties tab shown'),
    'addMenu.open': bool('The Add menu is open'),
    'objects.count': num('Objects in the scene', 100),
    'sphere.exists': bool('A UV sphere is in the scene'),
    'cube.x': { type: 'number', min: -1000, max: 1000, description: 'Cube location X (m)' },
    'cube.y': { type: 'number', min: -1000, max: 1000, description: 'Cube location Y (m)' },
    'cube.z': { type: 'number', min: -1000, max: 1000, description: 'Cube location Z (m)' },
    'sphere.x': { type: 'number', min: -1000, max: 1000, description: 'Sphere location X (m)' },
    'sphere.scale': { type: 'number', min: 0, max: 1000, description: 'Sphere uniform scale' },
    'sphere.smooth': bool('The sphere is shaded smooth'),
    'cube.bevel': bool('The cube has a Bevel modifier'),
    'cube.bevelSegments': num('Bevel segments', 100),
    'cube.material': bool('The cube has a material'),
    'cube.color': str('Cube base colour name'),
    'render.done': bool('An image was rendered'),
    'render.open': bool('The render window is open'),
  },
)

export const PRACTICE_CAPABILITIES = {
  'git-sim': PRACTICE_GIT_CAPABILITIES,
  'linux-sim': LINUX_CAPABILITIES,
  'octave-sim': PRACTICE_OCTAVE_CAPABILITIES,
  'python-sim': PYTHON_CAPABILITIES,
  'c-sim': C_CAPABILITIES,
  'arduino-sim': PRACTICE_ARDUINO_CAPABILITIES,
  'kicad-sim': KICAD_CAPABILITIES,
  'web-sim': WEB_CAPABILITIES,
  'security-sim': SECURITY_CAPABILITIES,
  'blender-sim': BLENDER_CAPABILITIES,
} as const
export type PracticeSimulatorId = keyof typeof PRACTICE_CAPABILITIES
