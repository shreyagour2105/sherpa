/**
 * A learner's solution for every step of every practice-simulator lesson.
 * Used twice: the engine test replays them through each simulator's reducer,
 * and the Playwright journey test performs them in the real UI. If a lesson
 * can't be finished this way, both tests fail.
 *
 * run      → type `value` into the target input and press Enter
 * set_text → replace the target field's text with `value`
 * click    → click the target
 */
export interface SolutionAction {
  type: 'run' | 'set_text' | 'click'
  target: string
  value?: string
}
export type LessonSolution = SolutionAction[][]

const run = (target: string) => (value: string): SolutionAction => ({ type: 'run', target, value })
const click = (target: string): SolutionAction => ({ type: 'click', target })
const setText = (target: string, value: string): SolutionAction => ({ type: 'set_text', target, value })

const C_HELLO_EDITED = '#include <stdio.h>\n\nint main(void) {\n    printf("Hello, C!\\n");\n    return 0;\n}\n'
const C_BROKEN_FIXED = '#include <stdio.h>\n\nint main(void) {\n    int year = 2026;\n    printf("Hello from %d!\\n", year);\n    return 0;\n}\n'
const avg = (decl: string, fmt: string) =>
  `#include <stdio.h>\n\nint main(void) {\n    int total = 7;\n    int count = 2;\n    ${decl};\n    printf("Average: ${fmt}\\n", average);\n    return 0;\n}\n`
const C_AVG_DOUBLE = avg('double average = total / count', '%.2f')
const C_AVG_CAST = avg('double average = (double) total / count', '%.2f')

const BLINK_200 = 'void setup() {\n  pinMode(13, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(13, HIGH);\n  delay(200);\n  digitalWrite(13, LOW);\n  delay(200);\n}\n'

const webPage = (body: string) =>
  `<!DOCTYPE html>\n<html lang="en">\n  <head>\n    <title>My first page</title>\n  </head>\n  <body>\n    ${body}\n  </body>\n</html>\n`
const LIKE_JS =
  "const button = document.querySelector('#like');\nbutton.addEventListener('click', () => {\n  const count = document.querySelector('#count');\n  count.textContent = Number(count.textContent) + 1;\n});\n"

const sh = run('linux.term.input')
const py = run('py.repl.input')
const cc = run('c.term.input')

export const PRACTICE_SOLUTIONS: Record<string, LessonSolution> = {
  'linux-navigate': [[sh('pwd')], [sh('ls')], [sh('cd Documents')], [sh('cat notes.txt')], [sh('cd ..')]],
  'linux-files': [
    [sh('mkdir archive')],
    [sh('mv Downloads/report-final.txt archive/')],
    [sh('cp Documents/notes.txt archive/notes-backup.txt')],
    [sh('rm Downloads/old-installer.sh')],
    [sh('ls -l archive')],
  ],
  'linux-pipes': [
    [sh('man grep')],
    [sh('grep ERROR logs/app.log')],
    [sh('grep ERROR logs/app.log | wc -l')],
    [sh('grep ERROR logs/app.log > errors.txt')],
    [sh('cat errors.txt')],
  ],
  'python-values': [
    [py('name = "Ada"')],
    [py('print("Hello,", name)')],
    [py('age = 36')],
    [py('age + 1')],
    [py('print(name + " is " + str(age))')],
  ],
  'python-lists': [[py('temps = [21, 23, 19, 25]')], [py('len(temps)')], [py('temps.append(22)')], [py('sum(temps) / len(temps)')], [py('max(temps)')]],
  'python-decisions': [
    [py('temp = 31')],
    [py('temp > 30')],
    [py('if temp > 30: print("Hot day")')],
    [py('for t in [18, 25, 33]: print(t * 9 / 5 + 32)')],
  ],
  'c-compile-run': [
    [cc('ls')],
    [cc('gcc hello.c -o hello')],
    [cc('./hello')],
    [setText('c.editor', C_HELLO_EDITED)],
    [cc('gcc hello.c -o hello'), cc('./hello')],
  ],
  'c-fix-errors': [[cc('gcc hello.c -o hello')], [setText('c.editor', C_BROKEN_FIXED)], [cc('gcc hello.c -o hello')], [cc('./hello')]],
  'c-types': [
    [cc('gcc average.c -o average'), cc('./average')],
    [setText('c.editor', C_AVG_DOUBLE)],
    [cc('gcc average.c -o average'), cc('./average')],
    [setText('c.editor', C_AVG_CAST)],
    [cc('gcc average.c -o average'), cc('./average')],
  ],
  'arduino-blink': [[click('ard.snippet.pinmode')], [click('ard.snippet.on')], [click('ard.snippet.off')], [click('ard.verify')], [click('ard.upload')]],
  'arduino-timing': [[click('ard.upload')], [setText('ard.editor', BLINK_200)], [click('ard.upload')]],
  'arduino-sensor': [
    [click('ard.snippet.serial-begin')],
    [click('ard.snippet.read')],
    [click('ard.snippet.print')],
    [click('ard.upload'), click('ard.serial.open')],
    [setText('ard.pot', '900')],
  ],
  'kicad-schematic': [
    [click('kc.sch.add-symbol')],
    [click('kc.lib.battery')],
    [click('kc.lib.resistor'), click('kc.lib.led')],
    [click('kc.sch.wire')],
    [click('kc.pin.bt1-pos'), click('kc.pin.r1-1')],
    [click('kc.pin.r1-2'), click('kc.pin.d1-a')],
    [click('kc.pin.d1-k'), click('kc.pin.bt1-neg')],
    [click('kc.sch.erc')],
  ],
  'kicad-footprints': [
    [click('kc.sch.footprints')],
    [click('kc.fp.row-r1')],
    [click('kc.fp.opt-r0805')],
    [click('kc.fp.row-d1'), click('kc.fp.opt-led3mm')],
    [click('kc.fp.apply')],
  ],
  'kicad-pcb': [
    [click('kc.view.pcb')],
    [click('kc.pcb.update')],
    [click('kc.pcb.rats-bt1-r1'), click('kc.pcb.rats-r1-d1'), click('kc.pcb.rats-d1-bt1')],
    [click('kc.pcb.drc')],
  ],
  'web-structure': [
    [setText('web.editor', webPage('<h1>Hello, web</h1>'))],
    [setText('web.editor', webPage('<h1>Hello, web</h1>\n    <p>This is my first web page.</p>'))],
    [setText('web.editor', webPage('<h1>Hello, web</h1>\n    <p>This is my first web page.</p>\n    <a href="https://developer.mozilla.org">MDN Web Docs</a>'))],
    [setText('web.editor', webPage('<h1>Hello, web</h1>\n    <p>This is my first web page.</p>\n    <a href="https://developer.mozilla.org">MDN Web Docs</a>\n    <ul><li>HTML</li><li>CSS</li></ul>'))],
  ],
  'web-style': [
    [click('web.tab.css')],
    [setText('web.editor', 'h1 { color: #2f6b3a; }\n')],
    [setText('web.editor', 'h1 { color: #2f6b3a; }\nbody { font-family: sans-serif; max-width: 40rem; margin: 0 auto; }\n')],
    [setText('web.editor', 'h1 { color: #2f6b3a; }\nbody { font-family: sans-serif; max-width: 40rem; margin: 0 auto; }\n.cards { display: flex; gap: 1rem; }\n')],
  ],
  'web-interactive': [
    [click('web.tab.js')],
    [setText('web.editor', "const button = document.querySelector('#like');\n")],
    [setText('web.editor', "const button = document.querySelector('#like');\nbutton.addEventListener('click', () => {\n});\n")],
    [setText('web.editor', LIKE_JS)],
    [click('web.preview.like'), click('web.preview.like')],
  ],
  'sec-sql-injection': [
    [setText('sec.login.user', 'sam'), setText('sec.login.pass', 'guess'), click('sec.login.submit')],
    [click('sec.view.logs')],
    [click('sec.view.app'), setText('sec.login.user', "' OR '1'='1"), setText('sec.login.pass', 'x'), click('sec.login.submit')],
    [click('sec.view.code'), click('sec.fix.param')],
    [click('sec.view.app'), setText('sec.login.user', "' OR '1'='1"), setText('sec.login.pass', 'x'), click('sec.login.submit')],
  ],
  'sec-access-control': [
    [run('sec.addr.input')('/invoices/1042')],
    [run('sec.addr.input')('/invoices/1041')],
    [click('sec.view.code'), click('sec.fix.ownership')],
    [click('sec.view.app'), run('sec.addr.input')('/invoices/1041')],
  ],
  'sec-passwords': [
    [click('sec.view.db')],
    [click('sec.attack.guess')],
    [click('sec.view.code'), click('sec.fix.hash')],
    [click('sec.fix.ratelimit')],
    [click('sec.view.db'), click('sec.attack.guess')],
  ],
  'blender-objects': [
    [click('bl.outliner.cube')],
    [setText('bl.prop.loc-x', '2')],
    [click('bl.add.menu'), click('bl.add.sphere')],
    [setText('bl.prop.scale', '0.5')],
  ],
  'blender-modeling': [
    [click('bl.outliner.cube')],
    [click('bl.prop.tab-modifiers'), click('bl.mod.add-bevel')],
    [setText('bl.mod.segments', '3')],
    [click('bl.outliner.sphere'), click('bl.object.shade-smooth')],
  ],
  'blender-render': [
    [click('bl.outliner.cube')],
    [click('bl.prop.tab-material'), click('bl.mat.new')],
    [click('bl.mat.swatch-orange')],
    [click('bl.render.image')],
  ],
}

/**
 * What a learner adds on top of a scenario's lesson walkthrough to finish its lab or project. Each lab
 * asks for one skill from a sibling lesson as well, so replaying the lesson alone never completes it.
 */
const C_HELLO_2030 = C_BROKEN_FIXED.replace('2026', '2030')
const BLINK_SERIAL = 'void setup() {\n  pinMode(13, OUTPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  digitalWrite(13, HIGH);\n  Serial.println("on");\n  delay(200);\n  digitalWrite(13, LOW);\n  delay(200);\n}\n'
const AVG_NINE = avg('double average = (double) total / count', '%.2f').replace('int total = 7', 'int total = 9')
export const LAB_EXTENSIONS: Record<string, LessonSolution> = {
  'linux-tidy-home': [[sh('ls archive > contents.txt')]],
  'linux-log-triage': [[sh('mkdir archive')]],
  'python-sensor-readings': [[py('for t in temps: print(t)')]],
  'python-unit-converter': [[py('temps = [18, 25, 33]')], [py('for t in temps: print(t * 9 / 5 + 32)')]],
  'c-repair-program': [[setText('c.editor', C_HELLO_2030)], [cc('gcc hello.c -o hello'), cc('./hello')]],
  'c-accurate-average': [[setText('c.editor', AVG_NINE)], [cc('gcc average.c -o average'), cc('./average')]],
  'arduino-signal-lamp': [[setText('ard.editor', BLINK_SERIAL)], [click('ard.upload')]],
  'arduino-dial-monitor': [[click('ard.snippet.pinmode')], [click('ard.snippet.on')], [click('ard.upload')], [setText('ard.pot', '700')]],
  'kicad-led-circuit': [[click('kc.sch.footprints')], [click('kc.fp.row-r1')], [click('kc.fp.opt-r0805')], [click('kc.fp.row-d1'), click('kc.fp.opt-led3mm')], [click('kc.fp.apply')], [click('kc.view.pcb')], [click('kc.pcb.update')]],
  'kicad-board-handoff': [[click('kc.view.schematic')], [click('kc.sch.footprints')], [click('kc.fp.row-d1'), click('kc.fp.opt-led5mm')], [click('kc.fp.apply')], [click('kc.view.pcb')], [click('kc.pcb.update')], [click('kc.pcb.rats-bt1-r1'), click('kc.pcb.rats-r1-d1'), click('kc.pcb.rats-d1-bt1')], [click('kc.pcb.drc')]],
  'web-profile-page': [[click('web.tab.css')], [setText('web.editor', '.cards { display: flex; gap: 1rem; }\n')]],
  'web-like-counter': [[click('web.tab.css')], [setText('web.editor', 'h1 { color: #2f6b3a; }\n')]],
  'security-fix-login': [[click('sec.view.code'), click('sec.fix.hash')]],
  'security-harden-passwords': [[click('sec.fix.ownership')]],
  'blender-scene-layout': [[click('bl.outliner.sphere'), click('bl.object.shade-smooth')]],
  'blender-product-shot': [[click('bl.outliner.cube'), click('bl.prop.tab-object'), setText('bl.prop.loc-x', '0')]],
}
