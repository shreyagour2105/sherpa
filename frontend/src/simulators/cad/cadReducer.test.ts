import { CAD_CAPABILITIES, CAD_TARGET_IDS } from '@sherpa/shared'
import { describe, expect, it } from 'vitest'
import { applyCadAction, cadFields, createInitialCadState, SKETCH_ID } from './cadReducer'

const ids = CAD_TARGET_IDS

describe('cadReducer', () => {
  it('completes the sketch -> rectangle -> dimensions -> finish -> extrude workflow', () => {
    let state = createInitialCadState()
    expect(state.mode).toBe('part')

    state = applyCadAction(state, { type: 'select_tool', target: ids.toolbarSketch, tool: 'sketch' })
    expect(state.lastAction?.ok).toBe(true)
    expect(state.mode).toBe('sketch')
    expect(state.activeSketch?.plane).toBeNull()

    state = applyCadAction(state, { type: 'select_plane', target: ids.viewportPlaneTop, plane: 'top' })
    expect(state.lastAction?.ok).toBe(true)
    expect(state.activeSketch?.plane).toBe('top')

    state = applyCadAction(state, { type: 'select_tool', target: ids.toolbarRectangle, tool: 'rectangle' })
    expect(state.lastAction?.ok).toBe(true)
    expect(state.activeTool).toBe('rectangle')

    state = applyCadAction(state, { type: 'draw_rectangle', target: ids.viewport, x1: -20, y1: -10, x2: 25, y2: 15 })
    expect(state.lastAction?.ok).toBe(true)
    expect(state.activeSketch?.rectangle).toEqual({ x: -20, y: -10, width: 45, height: 25 })

    state = applyCadAction(state, { type: 'set_dimension', target: ids.propsWidth, dimension: 'width', value: 60 })
    state = applyCadAction(state, { type: 'set_dimension', target: ids.propsHeight, dimension: 'height', value: 40 })
    expect(state.activeSketch?.rectangle).toEqual({ x: -20, y: -10, width: 60, height: 40 })

    state = applyCadAction(state, { type: 'finish_sketch', target: ids.toolbarFinishSketch })
    expect(state.mode).toBe('part')
    expect(state.features).toHaveLength(1)

    state = applyCadAction(state, { type: 'select_tool', target: ids.toolbarExtrude, tool: 'extrude' })
    expect(state.mode).toBe('extrude')

    state = applyCadAction(state, { type: 'select_profile', target: ids.viewportProfile })
    expect(state.extrudeDraft?.profileId).toBe(SKETCH_ID)

    state = applyCadAction(state, { type: 'set_extrude_depth', target: ids.propsDepth, value: 20 })
    state = applyCadAction(state, { type: 'confirm_extrude', target: ids.propsExtrudeConfirm })
    expect(state.lastAction?.ok).toBe(true)
    expect(state.mode).toBe('part')
    expect(state.features).toHaveLength(2)

    const fields = cadFields(state)
    expect(fields['solid.count']).toBe(1)
    expect(fields['solid.depth']).toBe(20)
    expect(fields['solid.width']).toBe(60)
    expect(fields['solid.height']).toBe(40)
  })

  it('rejects invalid operations without corrupting model state', () => {
    let state = createInitialCadState()

    // Cannot extrude before a sketch exists
    const noSketchExtrude = applyCadAction(state, { type: 'select_tool', target: ids.toolbarExtrude, tool: 'extrude' })
    expect(noSketchExtrude.lastAction?.ok).toBe(false)
    expect(noSketchExtrude.mode).toBe('part')

    // Cannot use rectangle before starting a sketch
    const noSketchRect = applyCadAction(state, { type: 'select_tool', target: ids.toolbarRectangle, tool: 'rectangle' })
    expect(noSketchRect.lastAction?.ok).toBe(false)

    // Start sketch and select plane
    state = applyCadAction(state, { type: 'select_tool', target: ids.toolbarSketch, tool: 'sketch' })
    state = applyCadAction(state, { type: 'select_plane', target: ids.treePlaneTop, plane: 'top' })
    state = applyCadAction(state, { type: 'select_tool', target: ids.toolbarRectangle, tool: 'rectangle' })

    // Reject tiny (<1 mm) rectangle
    const tiny = applyCadAction(state, { type: 'draw_rectangle', target: ids.viewport, x1: 0, y1: 0, x2: 0.2, y2: 0.2 })
    expect(tiny.lastAction?.ok).toBe(false)
    expect(tiny.activeSketch?.rectangle).toBeNull()

    // Reject out-of-bounds rectangle
    const oob = applyCadAction(state, { type: 'draw_rectangle', target: ids.viewport, x1: 0, y1: 0, x2: 999, y2: 10 })
    expect(oob.lastAction?.ok).toBe(false)

    // Draw valid rectangle
    state = applyCadAction(state, { type: 'draw_rectangle', target: ids.viewport, x1: 0, y1: 0, x2: 20, y2: 20 })

    // Cannot switch plane after drawing
    const switchPlane = applyCadAction(state, { type: 'select_plane', target: ids.treePlaneFront, plane: 'front' })
    expect(switchPlane.lastAction?.ok).toBe(false)
    expect(switchPlane.activeSketch?.plane).toBe('top')

    // Reject invalid dimensions (<= 0, > 500, NaN)
    for (const bad of [0, -5, 501, Number.NaN]) {
      const res = applyCadAction(state, { type: 'set_dimension', target: ids.propsWidth, dimension: 'width', value: bad })
      expect(res.lastAction?.ok).toBe(false)
      expect(res.activeSketch?.rectangle?.width).toBe(20)
    }

    // Finish sketch, then reject invalid extrude depths and un-selected profile confirm
    state = applyCadAction(state, { type: 'finish_sketch', target: ids.toolbarFinishSketch })
    state = applyCadAction(state, { type: 'select_tool', target: ids.toolbarExtrude, tool: 'extrude' })

    const noProfileConfirm = applyCadAction(state, { type: 'confirm_extrude', target: ids.propsExtrudeConfirm })
    expect(noProfileConfirm.lastAction?.ok).toBe(false)

    for (const bad of [0, -1, 501, Number.POSITIVE_INFINITY]) {
      const res = applyCadAction(state, { type: 'set_extrude_depth', target: ids.propsDepth, value: bad })
      expect(res.lastAction?.ok).toBe(false)
    }
  })

  it('supports edit_sketch and restores original sketch on cancel_sketch', () => {
    let state = createInitialCadState()
    state = applyCadAction(state, { type: 'select_tool', target: ids.toolbarSketch, tool: 'sketch' })
    state = applyCadAction(state, { type: 'select_plane', target: ids.treePlaneTop, plane: 'top' })
    state = applyCadAction(state, { type: 'select_tool', target: ids.toolbarRectangle, tool: 'rectangle' })
    state = applyCadAction(state, { type: 'draw_rectangle', target: ids.viewport, x1: 0, y1: 0, x2: 30, y2: 20 })
    state = applyCadAction(state, { type: 'finish_sketch', target: ids.toolbarFinishSketch })

    state = applyCadAction(state, { type: 'edit_sketch', target: ids.treeSketchEdit })
    expect(state.mode).toBe('sketch')
    expect(state.features).toHaveLength(0)

    state = applyCadAction(state, { type: 'set_dimension', target: ids.propsWidth, dimension: 'width', value: 99 })
    expect(state.activeSketch?.rectangle?.width).toBe(99)

    state = applyCadAction(state, { type: 'cancel_sketch', target: ids.toolbarCancelSketch })
    expect(state.mode).toBe('part')
    expect(state.features).toHaveLength(1)
    expect(cadFields(state)['profile.width']).toBe(30)
  })

  it('exposes only allowlisted capability fields in cadFields()', () => {
    const fields = cadFields(createInitialCadState())
    const allowed = new Set(Object.keys(CAD_CAPABILITIES.fields))
    for (const key of Object.keys(fields)) {
      expect(allowed.has(key)).toBe(true)
    }
  })

  it('supports edge selection, fillet radius validation, and fillet feature creation', () => {
    let state = createInitialCadState()
    state = applyCadAction(state, { type: 'select_tool', target: ids.toolbarSketch, tool: 'sketch' })
    state = applyCadAction(state, { type: 'select_plane', target: ids.treePlaneTop, plane: 'top' })
    state = applyCadAction(state, { type: 'select_tool', target: ids.toolbarRectangle, tool: 'rectangle' })
    state = applyCadAction(state, { type: 'draw_rectangle', target: ids.viewport, x1: 0, y1: 0, x2: 60, y2: 40 })
    state = applyCadAction(state, { type: 'finish_sketch', target: ids.toolbarFinishSketch })
    state = applyCadAction(state, { type: 'select_tool', target: ids.toolbarExtrude, tool: 'extrude' })
    state = applyCadAction(state, { type: 'select_profile', target: ids.viewportProfile })
    state = applyCadAction(state, { type: 'set_extrude_depth', target: ids.propsDepth, value: 20 })
    state = applyCadAction(state, { type: 'confirm_extrude', target: ids.propsExtrudeConfirm })

    // Select an edge
    state = applyCadAction(state, { type: 'select_edge', target: ids.viewportEdge, edgeId: 'edge-top-front' })
    expect(state.lastAction?.ok).toBe(true)
    expect(state.selection).toEqual({ kind: 'edge', id: 'edge-top-front' })

    // Open fillet tool (carries selected edge)
    state = applyCadAction(state, { type: 'select_tool', target: ids.toolbarFillet, tool: 'fillet' })
    expect(state.mode).toBe('fillet')
    expect(state.filletDraft?.edgeId).toBe('edge-top-front')

    // Reject invalid / impossible radii (0, -2, >= half of shortest 20mm edge = 10mm)
    for (const bad of [0, -2, 10, 25, Number.NaN]) {
      const res = applyCadAction(state, { type: 'set_fillet_radius', target: ids.propsFilletRadius, value: bad })
      expect(res.lastAction?.ok).toBe(false)
    }

    // Apply valid 3 mm radius and confirm
    state = applyCadAction(state, { type: 'set_fillet_radius', target: ids.propsFilletRadius, value: 3 })
    state = applyCadAction(state, { type: 'confirm_fillet', target: ids.propsFilletConfirm })
    expect(state.lastAction?.ok).toBe(true)
    expect(state.mode).toBe('part')
    expect(state.features).toHaveLength(3)
    expect(cadFields(state)['fillet.count']).toBe(1)
    expect(cadFields(state)['fillet.appliedRadius']).toBe(3)
  })
})
