import { useApp } from '../context/AppContext';

export function ManagementSystemPage() {
  const { t } = useApp();

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 min-h-[60vh]">
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#231F6B] dark:text-white">
        {t.nav.managementSystem}
      </h1>
    </section>
  );
}
