import type { ArduinoMode } from '@sherpa/shared'

export interface ArduinoSketch {
  title: string
  setup: string
  loop: string
  note: string
}

export const ARDUINO_SKETCHES: Record<ArduinoMode, ArduinoSketch> = {
  blink: {
    title: 'Blink',
    setup: 'pinMode(LED_BUILTIN, OUTPUT);',
    loop: 'digitalWrite(LED_BUILTIN, HIGH);\ndelay(1000);\ndigitalWrite(LED_BUILTIN, LOW);\ndelay(1000);',
    note: 'Each loop() step below represents one full blink cycle, so the LED changes state every time you step.',
  },
  button: {
    title: 'Button input',
    setup: 'pinMode(2, INPUT);\npinMode(LED_BUILTIN, OUTPUT);',
    loop: 'int pressed = digitalRead(2);\ndigitalWrite(LED_BUILTIN, pressed);',
    note: 'The button is wired to pin 2. While it is pressed, the built-in LED mirrors the input.',
  },
  analog: {
    title: 'Analogue sensor',
    setup: 'Serial.begin(9600);',
    loop: 'int reading = analogRead(A0);\nSerial.println(reading);\ndelay(250);',
    note: 'analogRead() turns a voltage between 0 V and 5 V into a number from 0 to 1023.',
  },
  pwm: {
    title: 'PWM brightness',
    setup: 'pinMode(9, OUTPUT);',
    loop: 'analogWrite(9, duty);\ndelay(20);',
    note: 'PWM switches pin 9 very quickly. A duty cycle of 0 is off, 128 is about half brightness and 255 is full.',
  },
  traffic: {
    title: 'Traffic light state machine',
    setup: 'pinMode(4, OUTPUT);\npinMode(5, OUTPUT);\npinMode(6, OUTPUT);',
    loop: 'setLights(RED);\nwaitForNextState();\nsetLights(GREEN);',
    note: 'A state variable decides which lamp is on. Each step advances red → green → yellow → red.',
  },
}
