"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { name: "Dashboard", href: "/dashboard" },
  { name: "Meta", href: "/meta" },
  { name: "Regions", href: "/regions" },
  { name: "Brawlers", href: "/brawlers" },
  { name: "Maps", href: "/maps" },
  { name: "Settings", href: "/settings" },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="sidebar w-64 min-h-screen px-4 py-6">
      <div className="text-xl font-bold text-blue-400 mb-8">
        Brawlytics
      </div>

      <nav className="flex flex-col gap-1">
        {items.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.name}
              href={item.href}
              className={`px-4 py-2 rounded-lg text-sm ${
                active ? "nav-active" : "text-gray-300 hover:bg-[#16213a]"
              }`}
            >
              {item.name}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

// update v1.1
