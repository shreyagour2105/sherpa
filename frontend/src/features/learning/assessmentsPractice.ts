import type { Predicate } from '@sherpa/shared'
import type { AssessmentSpec } from './assessments'

/**
 * Challenge labs and final projects for the practice-simulator courses (Linux, Python, C, Arduino,
 * KiCad, Web, Security, Blender). Each starts from a course scenario and states only the outcome:
 * Check My Work reads the live simulator state, and nothing here says which control to use.
 */
const eq = (field: string, value: string | number | boolean): Predicate => ({ op: 'equals', field, value })
const atLeast = (field: string, n: number): Predicate => ({ op: 'inRange', field, min: n, max: 1_000_000 })
const between = (field: string, min: number, max: number): Predicate => ({ op: 'inRange', field, min, max })
const all = (...conditions: Predicate[]): Predicate => ({ op: 'all', conditions })

type Draft = Omit<AssessmentSpec, 'criteria'> & { criteria?: string[] }
const CRITERIA = ['Checks read the live practice workspace, not a transcript.', 'Any valid approach that reaches the end state passes.', 'Check as often as you like; there is no penalty. Reset starts again.']
const spec = (d: Draft): AssessmentSpec => ({ ...d, criteria: d.criteria ?? CRITERIA })

const SHELL = ['Terminal', 'File listing', 'Manual pages']
const PY = ['Python console', 'Variables panel']
const CT = ['Source editor', 'Terminal with gcc']
const ARD = ['Code editor', 'Verify and Upload', 'Board and Serial Monitor']
const KC = ['Schematic editor', 'Symbol library', 'Wire tool', 'ERC and DRC', 'PCB editor']
const WEB = ['HTML, CSS and JavaScript editors', 'Live preview']
const SEC = ['Application and Database views', 'Code panel', 'Request bar', 'Server logs']
const BL = ['3D viewport', 'Outliner', 'Properties editor', 'Add menu', 'Render']

export const PRACTICE_ASSESSMENTS: Record<string, AssessmentSpec> = Object.fromEntries(
  [
    spec({
      id: 'linux-tidy-home', kind: 'lab', title: 'Tidy a home directory', tool: 'linux-sim', scenario: 'linux-files',
      brief: 'The home directory is cluttered. Reorganise it from the shell so every file ends up where it belongs.',
      objectives: ['Create and use a directory.', 'Move, copy and remove files safely.'],
      deliverables: ['A directory named archive in the home folder.', 'report-final.txt lives in archive and no longer in Downloads.', 'A backup copy of notes.txt is in archive, and the original stays in Documents.', 'The old installer script is gone from Downloads.'],
      tools: SHELL,
      requirements: [
        { id: 'dir', text: 'archive exists in the home folder', check: eq('dir.archive', true) },
        { id: 'report', text: 'The report is in archive and not in Downloads', check: all(eq('archive.hasReport', true), eq('downloads.hasReport', false)) },
        { id: 'backup', text: 'notes.txt is backed up in archive and still in Documents', check: all(eq('archive.hasNotesBackup', true), eq('documents.hasNotes', true)) },
        { id: 'installer', text: 'The old installer has been removed', check: eq('downloads.hasInstaller', false) },
      ],
    }),
    spec({
      id: 'linux-log-triage', kind: 'project', title: 'Triage a log with pipelines', tool: 'linux-sim', scenario: 'linux-pipes',
      brief: 'A service wrote a long log. Produce a trimmed list of its errors and keep that result in a file in the home folder.',
      objectives: ['Combine commands with a pipe.', 'Redirect output into a file.'],
      deliverables: ['At least one pipeline joining two commands.', 'At least one command whose output is redirected to a file.', 'errors.txt in the home folder contains the filtered lines.'],
      tools: SHELL,
      requirements: [
        { id: 'pipe', text: 'A pipeline was used', check: eq('pipe.used', true), sticky: true },
        { id: 'redirect', text: 'Output was redirected to a file', check: eq('redirect.used', true), sticky: true },
        { id: 'file', text: 'errors.txt holds the filtered lines', check: atLeast('errorsFile.lines', 1) },
      ],
    }),
    spec({
      id: 'python-sensor-readings', kind: 'lab', title: 'Collect and summarise readings', tool: 'python-sim', scenario: 'python-lists',
      brief: 'Record a set of temperature readings and work out their total with Python.',
      objectives: ['Store several values in one variable.', 'Summarise a list with built-in functions.'],
      deliverables: ['A list named temps holding at least five numbers that add up to at least 100.', 'The total of temps displayed in the console.'],
      tools: PY,
      requirements: [
        { id: 'list', text: 'temps holds at least five readings', check: atLeast('var.temps.length', 5) },
        { id: 'total', text: 'The readings add up to at least 100', check: atLeast('var.temps.sum', 100) },
      ],
    }),
    spec({
      id: 'python-unit-converter', kind: 'project', title: 'Convert a batch of temperatures', tool: 'python-sim', scenario: 'python-decisions',
      brief: 'Convert several Celsius readings to Fahrenheit in one go, and print every result.',
      objectives: ['Repeat work with a loop.', 'Combine numbers, arithmetic and printing.'],
      deliverables: ['A variable named temp holding a numeric reading.', 'A loop that handles at least three readings.', 'Each converted value printed.'],
      tools: PY,
      requirements: [
        { id: 'temp', text: 'temp holds a numeric reading', check: { op: 'notEquals', field: 'var.temp', value: null } },
        { id: 'loop', text: 'A loop ran for at least three readings', check: all(eq('loop.used', true), atLeast('loop.iterations', 3)) },
        { id: 'print', text: 'At least three results were printed', check: atLeast('printed.count', 3) },
      ],
    }),
    spec({
      id: 'c-repair-program', kind: 'lab', title: 'Repair and run a broken program', tool: 'c-sim', scenario: 'c-fix-errors',
      brief: 'The program in the editor does not build. Get it to compile cleanly and run the finished binary.',
      objectives: ['Read compiler diagnostics.', 'Rebuild after every change.'],
      deliverables: ['A clean build with no errors.', 'The binary run after the latest edit.'],
      tools: CT,
      requirements: [
        { id: 'syntax', text: 'The source no longer has the syntax error', check: eq('source.missingSemicolon', false) },
        { id: 'build', text: 'The program builds successfully and is up to date', check: all(eq('build.status', 'ok'), eq('build.upToDate', true)) },
        { id: 'run', text: 'The latest build has been run', check: all(atLeast('run.count', 1), eq('run.upToDate', true)) },
      ],
    }),
    spec({
      id: 'c-accurate-average', kind: 'project', title: 'An accurate average', tool: 'c-sim', scenario: 'c-types',
      brief: 'The average printed by the program is wrong for some inputs. Make the program report 3.50 for its data, to two decimal places.',
      objectives: ['Pick a numeric type that fits the data.', 'Match the output format to the value.'],
      deliverables: ['The program prints Average: 3.50.', 'The printed result comes from the latest build.'],
      tools: CT,
      requirements: [
        { id: 'type', text: 'The average is computed with a floating-point type', check: eq('source.averageType', 'double') },
        { id: 'format', text: 'The result is formatted as a decimal number', check: eq('source.formatFloat', true) },
        { id: 'output', text: 'The program prints Average: 3.50 from the current build', check: all(eq('run.output', 'Average: 3.50'), eq('run.upToDate', true)) },
      ],
    }),
    spec({
      id: 'arduino-signal-lamp', kind: 'lab', title: 'A signal lamp', tool: 'arduino-sim', scenario: 'arduino-timing',
      brief: 'Program the board so its LED blinks five times a second, then run the program on the board.',
      objectives: ['Drive an output pin.', 'Control timing.'],
      deliverables: ['An LED that blinks, changing state every 200 ms.', 'A program that verifies and is uploaded.'],
      tools: ARD,
      requirements: [
        { id: 'verify', text: 'The sketch verifies', check: eq('verify.status', 'ok') },
        { id: 'uploaded', text: 'The current sketch is uploaded', check: eq('upload.done', true) },
        { id: 'blink', text: 'The LED changes state every 200 ms', check: all(eq('board.blinking', true), between('board.blinkMs', 190, 210)) },
      ],
    }),
    spec({
      id: 'arduino-dial-monitor', kind: 'project', title: 'A dial that reports to the computer', tool: 'arduino-sim', scenario: 'arduino-sensor',
      brief: 'Read the potentiometer and report its value to the computer, at least five times a second. Show that the reading follows the dial.',
      objectives: ['Read an analogue input.', 'Report values over the serial link.'],
      deliverables: ['A verified, uploaded sketch that reads the dial and prints each value.', 'The Serial Monitor open and showing output.', 'The dial moved away from its starting position.'],
      tools: ARD,
      requirements: [
        { id: 'code', text: 'The sketch reads the analogue input and prints it', check: all(eq('code.serialBegin', true), eq('code.analogRead', true), eq('code.serialPrint', true)) },
        { id: 'rate', text: 'Readings repeat at least five times a second', check: all({ op: 'notEquals', field: 'code.delayMs', value: 0 }, between('code.delayMs', 1, 200)) },
        { id: 'uploaded', text: 'The sketch verifies and is uploaded', check: all(eq('verify.status', 'ok'), eq('upload.done', true)) },
        { id: 'serial', text: 'The Serial Monitor shows output', check: atLeast('serial.lines', 1) },
        { id: 'dial', text: 'The dial was moved', check: eq('pot.moved', true) },
      ],
    }),
    spec({
      id: 'kicad-led-circuit', kind: 'lab', title: 'Draw an LED circuit', tool: 'kicad-sim', scenario: 'kicad-schematic',
      brief: 'Draw the schematic of a battery driving an LED through a resistor in a single loop, and make sure it passes the electrical rules check.',
      objectives: ['Capture a circuit as a schematic.', 'Check it with ERC.'],
      deliverables: ['A battery, a resistor and an LED.', 'Wiring that closes the loop with no stray connections.', 'A passing ERC.'],
      tools: KC,
      requirements: [
        { id: 'parts', text: 'Battery, resistor and LED are placed', check: all(eq('sym.battery', true), eq('sym.resistor', true), eq('sym.led', true)) },
        { id: 'loop', text: 'The three parts are wired into one loop', check: all(eq('net.bt1ToR1', true), eq('net.r1ToD1', true), eq('net.d1ToBt1', true)) },
        { id: 'tidy', text: 'No wire joins the wrong pins', check: between('wire.wrong', 0, 0) },
        { id: 'erc', text: 'ERC passes', check: eq('erc.status', 'pass') },
      ],
    }),
    spec({
      id: 'kicad-board-handoff', kind: 'project', title: 'From schematic to routed board', tool: 'kicad-sim', scenario: 'kicad-pcb',
      brief: 'Take a finished schematic through to a routed circuit board that passes the design rule check.',
      objectives: ['Move a design into the PCB editor.', 'Route connections.', 'Check the board against design rules.'],
      deliverables: ['The board updated from the schematic.', 'Every connection routed.', 'A passing DRC.'],
      tools: KC,
      requirements: [
        { id: 'update', text: 'The board is updated from the schematic', check: eq('pcb.updated', true) },
        { id: 'routes', text: 'All three connections are routed', check: atLeast('pcb.traces', 3) },
        { id: 'drc', text: 'DRC passes', check: eq('drc.status', 'pass') },
      ],
    }),
    spec({
      id: 'web-profile-page', kind: 'lab', title: 'Build a profile page', tool: 'web-sim', scenario: 'web-structure',
      brief: 'Mark up a small personal page that has a heading, a paragraph, a link to MDN and a list.',
      objectives: ['Structure content with HTML.'],
      deliverables: ['A main heading that reads Hello, web.', 'A paragraph.', 'A link to https://developer.mozilla.org.', 'A list.'],
      tools: WEB,
      requirements: [
        { id: 'h1', text: 'The page has a heading that reads Hello, web', check: all(eq('html.hasH1', true), eq('html.h1Text', 'Hello, web')) },
        { id: 'p', text: 'The page has a paragraph', check: eq('html.hasParagraph', true) },
        { id: 'link', text: 'The page links to MDN', check: all(eq('html.hasLink', true), eq('html.linkHref', 'https://developer.mozilla.org')) },
        { id: 'list', text: 'The page has a list', check: eq('html.hasList', true) },
      ],
    }),
    spec({
      id: 'web-like-counter', kind: 'project', title: 'An interactive like counter', tool: 'web-sim', scenario: 'web-interactive',
      brief: 'Make the Like button count clicks on the page, and show that it works by using it.',
      objectives: ['Respond to events with JavaScript.', 'Update the page from code.'],
      deliverables: ['A script that finds the button, listens for clicks and updates the displayed count.', 'At least two clicks registered in the preview.'],
      tools: WEB,
      requirements: [
        { id: 'select', text: 'The script finds the button', check: eq('js.selectsButton', true) },
        { id: 'listen', text: 'The script listens for clicks', check: eq('js.listensClick', true) },
        { id: 'update', text: 'The script updates the displayed count', check: eq('js.updatesCount', true) },
        { id: 'use', text: 'The counter reached at least 2 in the preview', check: atLeast('preview.count', 2) },
      ],
    }),
    spec({
      id: 'security-fix-login', kind: 'lab', title: 'Close a login hole', tool: 'security-sim', scenario: 'sec-sql-injection',
      brief: 'The login form can be bypassed with crafted input. Fix the application so crafted input no longer gets anyone in, and demonstrate it.',
      objectives: ['Recognise injectable queries.', 'Fix the cause, not the symptom.'],
      deliverables: ['A login query that treats user input purely as data.', 'A crafted login attempt rejected by the fixed application.'],
      tools: SEC,
      requirements: [
        { id: 'code', text: 'The login query no longer builds SQL from user input', check: eq('code.queryMode', 'param') },
        { id: 'blocked', text: 'A crafted login attempt was rejected', check: eq('login.injectionBlocked', true) },
      ],
    }),
    spec({
      id: 'security-harden-passwords', kind: 'project', title: 'Harden password handling', tool: 'security-sim', scenario: 'sec-passwords',
      brief: 'Stolen databases and guessing attacks are the threat. Change the application so neither attack gets through, and prove it with an attack run.',
      objectives: ['Store credentials safely.', 'Limit guessing attacks.'],
      deliverables: ['No readable passwords in the database.', 'Repeated guessing is stopped.', 'A guessing attack that is blocked.'],
      tools: SEC,
      requirements: [
        { id: 'storage', text: 'Passwords are not stored in readable form', check: eq('code.passwordStorage', 'hash') },
        { id: 'limit', text: 'Repeated guesses are limited', check: eq('code.rateLimit', true) },
        { id: 'attack', text: 'A guessing attack was run and blocked', check: all(eq('guess.ran', true), eq('guess.blocked', true)) },
      ],
    }),
    spec({
      id: 'blender-scene-layout', kind: 'lab', title: 'Lay out a scene', tool: 'blender-sim', scenario: 'blender-objects',
      brief: 'Set up a simple scene: add a sphere, make it half the size, and move the cube two units along X.',
      objectives: ['Add and transform objects.'],
      deliverables: ['A sphere with a scale of 0.5.', 'The cube at X = 2.', 'Four objects in the scene.'],
      tools: BL,
      requirements: [
        { id: 'sphere', text: 'A sphere exists with scale 0.5', check: all(eq('sphere.exists', true), between('sphere.scale', 0.49, 0.51)) },
        { id: 'cube', text: 'The cube sits at X = 2', check: between('cube.x', 1.99, 2.01) },
        { id: 'count', text: 'The scene has four objects', check: eq('objects.count', 4) },
      ],
    }),
    spec({
      id: 'blender-product-shot', kind: 'project', title: 'Render a product shot', tool: 'blender-sim', scenario: 'blender-render',
      brief: 'Give the cube an orange material and produce a finished render of the scene.',
      objectives: ['Assign a material.', 'Render an image.'],
      deliverables: ['The cube has an orange material.', 'A completed render.'],
      tools: BL,
      requirements: [
        { id: 'material', text: 'The cube has an orange material', check: all(eq('cube.material', true), eq('cube.color', 'orange')) },
        { id: 'render', text: 'A render has been completed', check: eq('render.done', true) },
      ],
    }),
  ].map((s) => [s.id, s]),
)

/** Which course each practice assessment belongs to, in display order: lab then project. */
export const PRACTICE_CAPSTONES: Record<string, string[]> = {
  'linux-command-line': ['linux-tidy-home', 'linux-log-triage'],
  'python-for-engineers': ['python-sensor-readings', 'python-unit-converter'],
  'c-programming': ['c-repair-program', 'c-accurate-average'],
  'arduino-basics': ['arduino-signal-lamp', 'arduino-dial-monitor'],
  'pcb-design': ['kicad-led-circuit', 'kicad-board-handoff'],
  'web-development': ['web-profile-page', 'web-like-counter'],
  'cybersecurity-fundamentals': ['security-fix-login', 'security-harden-passwords'],
  blender: ['blender-scene-layout', 'blender-product-shot'],
}
