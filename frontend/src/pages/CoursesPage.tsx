import { ArrowRight, Box, GitBranch, Terminal } from 'lucide-react'
import { Link } from 'react-router-dom'

export function CoursesPage() {
  return (
    <div className="min-h-screen bg-[#f4f2ec] text-[#252923]">
      <header className="px-6 py-3.5 bg-white border-b border-black/10 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="font-semibold tracking-tight text-base">Sherpa</span>
          <span className="text-xs text-neutral-500">Interactive Technical Learning</span>
        </div>
        <Link
          to="/lessons/cad-sketch-extrude"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#56764b] text-white hover:bg-[#47623d]"
        >
          <span>Resume CAD lesson</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-10 space-y-6">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">Courses</h1>
          <p className="text-sm text-neutral-600">
            Learn by doing inside interactive software simulators guided by Ecto.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Link
            to="/lessons/cad-sketch-extrude"
            className="group flex flex-col justify-between p-4 bg-white border border-black/15 rounded-lg hover:border-[#56764b] transition-colors"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Box className="w-5 h-5 text-[#56764b]" aria-hidden="true" />
                <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[#cedcc5]/60 text-[#252923]">
                  Available
                </span>
              </div>
              <h2 className="text-sm font-semibold group-hover:text-[#56764b]">
                Model and fillet a 3D CAD block
              </h2>
              <p className="text-xs text-neutral-600 leading-relaxed">
                Sketch on a reference plane, apply dimensions, extrude a solid, and round an edge with a fillet.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-black/10 flex items-center justify-between text-xs text-neutral-500">
              <span>9 steps · ~5 min</span>
              <span className="font-medium text-[#56764b] inline-flex items-center gap-1">
                Start <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </span>
            </div>
          </Link>

          <div className="flex flex-col justify-between p-4 bg-white/60 border border-black/10 rounded-lg opacity-75">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <GitBranch className="w-5 h-5 text-neutral-500" aria-hidden="true" />
                <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-neutral-200 text-neutral-700">
                  Upcoming
                </span>
              </div>
              <h2 className="text-sm font-semibold">GitHub pull request workflow</h2>
              <p className="text-xs text-neutral-600 leading-relaxed">
                Create a branch, fix a file, open a pull request, review diffs, and merge safely in simulation.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-black/10 text-xs text-neutral-500">
              Unlocks after CAD milestone
            </div>
          </div>

          <div className="flex flex-col justify-between p-4 bg-white/60 border border-black/10 rounded-lg opacity-75">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Terminal className="w-5 h-5 text-neutral-500" aria-hidden="true" />
                <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-neutral-200 text-neutral-700">
                  Upcoming
                </span>
              </div>
              <h2 className="text-sm font-semibold">Git fundamentals terminal</h2>
              <p className="text-xs text-neutral-600 leading-relaxed">
                Practice staging, committing, branching, and merging with a visual commit graph.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-black/10 text-xs text-neutral-500">
              Planned module
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
