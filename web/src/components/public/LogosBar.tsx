const COMPANIES = ['AeroCorp', 'LogiFleet', 'SkyOps', 'PowerGrid', 'UrbanMove', 'NovaDrones'];

export default function LogosBar() {
  return (
    <section className="border-y border-[#1a1a1a] bg-black py-12">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <p className="text-center text-xs uppercase tracking-widest text-zinc-600">
          Trusted by operations teams at
        </p>
        <div className="mt-8 grid grid-cols-3 gap-y-6 lg:flex lg:items-center lg:justify-between">
          {COMPANIES.map((company) => (
            <span
              key={company}
              className="text-center text-lg font-semibold text-zinc-600 transition-colors duration-200 hover:text-zinc-300"
            >
              {company}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
