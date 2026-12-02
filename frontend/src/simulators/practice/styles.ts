export const ring = (on: boolean) => (on ? 'ring-2 ring-[#56764B] ring-offset-1' : '')
export const btn =
  'cursor-pointer rounded-md border border-[#252923]/20 bg-white px-2.5 py-1 text-xs font-medium text-[#252923] hover:bg-[#F4F2EC] disabled:cursor-not-allowed disabled:opacity-50'
export const primary =
  'cursor-pointer rounded-md bg-[#2f6b3a] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#285c32] disabled:cursor-not-allowed disabled:opacity-50'
export const tabCls = (active: boolean) =>
  `-mb-px cursor-pointer border-b-2 px-3 py-2 text-xs font-medium ${active ? 'border-[#c2603a] text-[#252923]' : 'border-transparent text-[#252923]/75 hover:text-[#252923]'}`
