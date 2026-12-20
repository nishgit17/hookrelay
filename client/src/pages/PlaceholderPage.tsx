interface PlaceholderPageProps {
  title: string;
  description: string;
  milestone: string;
}

export function PlaceholderPage({
  title,
  description,
  milestone,
}: PlaceholderPageProps) {
  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-zinc-100 tracking-tight">
          {title}
        </h1>
        <p className="text-sm text-zinc-400 mt-1">{description}</p>
      </div>

      <div className="bg-[#141416] border border-zinc-800/90 rounded-lg p-8 text-center">
        <p className="text-sm font-medium text-zinc-200">{milestone}</p>
        <p className="text-xs text-zinc-500 mt-1.5">
          Your backend APIs for this view are live and authenticated.
        </p>
      </div>
    </div>
  );
}