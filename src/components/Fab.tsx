import { Plus } from 'lucide-react'

interface FabProps {
  onClick: () => void
}

export default function Fab({ onClick }: FabProps) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md">
      <button
        type="button"
        onClick={onClick}
        aria-label="新增零食"
        className="pointer-events-auto absolute right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] flex size-14 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg transition-transform hover:bg-emerald-600 active:scale-95"
      >
        <Plus size={28} aria-hidden />
      </button>
    </div>
  )
}
