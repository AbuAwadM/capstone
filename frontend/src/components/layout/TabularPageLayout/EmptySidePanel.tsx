interface EmptySidePanelProps {
  /** e.g. "Select a customer to see their orders and conversations." */
  message: string;
}

/** What the side panel shows while no row is selected and nothing is being added. */
export default function EmptySidePanel({ message }: EmptySidePanelProps) {
  return (
    <div className="flex h-full items-center justify-center bg-white rounded-lg shadow p-4 text-center text-sm text-gray-500">
      {message}
    </div>
  );
}
