# Digital Electronics — Sherpa Learning Guide

## Lesson 1: AND Gate
Objective: Understand how an AND gate works.

An AND gate produces output 1 only when both inputs are 1.

| A | B | Output |
|---|---|---|
| 0 | 0 | 0 |
| 0 | 1 | 0 |
| 1 | 0 | 0 |
| 1 | 1 | 1 |

Activity: Change both inputs and observe the output.
Hint: Both inputs must be HIGH.
Common mistake: Assuming one HIGH input is enough.

## Lesson 2: OR and NOT Gates
Objective: Understand OR and NOT operations.

OR produces 1 when at least one input is 1.
NOT reverses its single input.

OR truth table:

| A | B | Output |
|---|---|---|
| 0 | 0 | 0 |
| 0 | 1 | 1 |
| 1 | 0 | 1 |
| 1 | 1 | 1 |

NOT truth table:

| A | Output |
|---|---|
| 0 | 1 |
| 1 | 0 |

Activity: Test all possible inputs.
Common mistake: Confusing OR with AND.

## Lesson 3: NAND, NOR and XOR Gates
Objective: Explore three more logic gates.

NAND is the opposite of AND.
NOR is the opposite of OR.
XOR produces 1 when the inputs are different.

| A | B | NAND | NOR | XOR |
|---|---|---|---|---|
| 0 | 0 | 1 | 1 | 0 |
| 0 | 1 | 1 | 0 | 1 |
| 1 | 0 | 1 | 0 | 1 |
| 1 | 1 | 0 | 0 | 0 |

Activity: Compare the outputs of all three gates.
Common mistake: Thinking XOR behaves like OR.

## Lesson 4: Understanding Truth Tables
Objective: Learn how to represent logic circuits systematically.

A truth table lists every possible input combination and its corresponding output.

For n binary inputs, the number of combinations is 2^n.

For two inputs, there are four combinations:
00, 01, 10 and 11.

Activity: Generate the truth table for an AND gate.
Hint: List every input combination before calculating outputs.
Common mistake: Missing an input combination.

## Lesson 5: Building a Half-Adder
Objective: Understand binary addition using logic gates.

A half-adder adds two one-bit binary numbers.

Sum = A XOR B
Carry = A AND B

| A | B | Sum | Carry |
|---|---|---|---|
| 0 | 0 | 0 | 0 |
| 0 | 1 | 1 | 0 |
| 1 | 0 | 1 | 0 |
| 1 | 1 | 0 | 1 |

Activity: Test all four input combinations.
Hint: XOR calculates the sum and AND calculates the carry.
Common mistake: Confusing the sum output with the carry output.

## Learning Outcomes
After completing these lessons, learners should be able to:
- Explain basic logic gates.
- Construct and interpret truth tables.
- Distinguish NAND, NOR and XOR.
- Explain binary addition.
- Describe the operation of a half-adder.
