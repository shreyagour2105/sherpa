import { Link, NavLink } from 'react-router-dom'
import { Ecto } from '../features/ecto/Ecto'

const navClass = ({ isActive }: { isActive: boolean }) =>
  ['rounded px-2 py-1 hover:text-[#56764B]', isActive ? 'text-[#56764B]' : 'text-[#252923]/80'].join(' ')

export function SiteHeader() {
  return (
    <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
      <Link to="/" className="flex items-center gap-2" aria-label="Sherpa home">
        <Ecto size={28} />
        <span className="font-serif text-2xl leading-none tracking-tight text-[#252923]">Sherpa</span>
      </Link>
      <nav aria-label="Main" className="flex items-center gap-2 text-sm sm:gap-4">
        <NavLink to="/courses" className={navClass}>
          Courses
        </NavLink>
        <a href="/#how-it-works" className="hidden rounded px-2 py-1 text-[#252923]/80 hover:text-[#56764B] sm:inline">
          How it works
        </a>
        <Link
          to="/lessons/cad-sketch-extrude"
          className="rounded-md bg-[#252923] px-3.5 py-2 font-medium text-[#F4F2EC] hover:bg-[#3a3f37]"
        >
          Try the CAD lesson
        </Link>
      </nav>
    </header>
  )
}

export function SiteFooter() {
  return (
    <footer className="border-t border-[#252923]/10">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-8 text-xs text-[#252923]/70 sm:flex-row sm:justify-between">
        <p>Sherpa is free to use. Lessons credit their sources on every screen.</p>
        <p>Practice simulators are original and not affiliated with Onshape, GitHub or any tool vendor.</p>
      </div>
    </footer>
  )
}
