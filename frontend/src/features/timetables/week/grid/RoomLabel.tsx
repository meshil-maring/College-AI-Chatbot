import { MapPin } from 'lucide-react'

/** The room of a class, as the maker typed it. */
export default function RoomLabel({ room }: { room: string }) {
  return (
    <span className="flex items-start gap-1 text-xs text-muted">
      <MapPin aria-hidden="true" className="mt-0.5 size-3 shrink-0" />
      <span className="sr-only">Room</span>
      <span className="min-w-0 break-words">{room}</span>
    </span>
  )
}
