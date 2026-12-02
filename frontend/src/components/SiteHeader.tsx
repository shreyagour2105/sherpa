import { Link, NavLink } from 'react-router-dom'
import { Ecto } from '../features/ecto/Ecto'

const navClass = ({ isActive }: { isActive: boolean }) =>
  ['rounded px-2 py-1 hover:text-[#56764B]', isActive ? 'text-[#56764B]' : 'text-[#252923]/80'].join(' ')

export function SiteHeader() {
  return (
    <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-5">
      <Link to="/" className="flex items-center gap-2" aria-label="Sherpa home">
        <Ecto size={28} />
        <span className="font-serif text-2xl leading-none tracking-tight text-[#252923]">Sherpa</span>
      </Link>
      <nav aria-label="Main" className="flex items-center gap-1 text-sm sm:gap-3">
        <NavLink to="/courses" className={(st) => `${navClass(st)} whitespace-nowrap`}>
          <span className="sm:hidden">Courses</span>
          <span className="hidden sm:inline">Explore courses</span>
        </NavLink>
        <Link to={{ pathname: '/', hash: '#how-it-works' }} className="hidden rounded px-2 py-1 text-[#252923]/80 hover:text-[#56764B] md:inline">
          How it works
        </Link>
        <NavLink to="/about" className={(s) => `${navClass(s)} hidden sm:inline`}>
          About
        </NavLink>
        <Link
          to="/learn/cad-orientation"
          className="whitespace-nowrap rounded-md bg-[#252923] px-3.5 py-2 font-medium text-[#F4F2EC] hover:bg-[#3a3f37] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#56764B]"
        >
          Start learning
        </Link>
      </nav>
    </header>
  )
}

export function SiteFooter() {
  return (
    <footer className="border-t border-[#252923]/10">
      <div className="mx-auto grid max-w-6xl gap-4 px-6 py-8 text-xs leading-relaxed text-[#252923]/70 sm:grid-cols-[1fr_auto]">
        <div className="space-y-1">
          <p>
            <span className="font-serif text-sm text-[#252923]">Sherpa</span> · free interactive technical education, built
            in 24 hours by a three-person team.
          </p>
          <p>Practice simulators are original and not affiliated with Onshape, GitHub or any tool vendor. Every lesson names its sources.</p>
        </div>
        <nav aria-label="Footer" className="flex gap-4 sm:justify-end">
          <Link to="/courses" className="hover:text-[#56764B]">
            Courses
          </Link>
          <Link to="/generate" className="hover:text-[#56764B]">
            Generate a lesson
          </Link>
          <Link to="/about" className="hover:text-[#56764B]">
            About &amp; sources
          </Link>
          <Link to="/admin/observability" className="hover:text-[#56764B]">
            Observability
          </Link>
          <a href="https://github.com/uvcederulo-json/sherpa" className="hover:text-[#56764B]">
            Source code
          </a>
        </nav>
      </div>
    </footer>
  )
}
