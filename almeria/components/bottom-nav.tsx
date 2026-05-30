"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Users, ReceiptText, User } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/inicio", label: "Início", icon: Home },
  { href: "/subusuarios", label: "Subusuários", icon: Users },
  { href: "/extrato", label: "Extrato", icon: ReceiptText },
  { href: "/perfil", label: "Perfil", icon: User },
];

export function BottomNav() {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 flex border-t bg-white">
      {items.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          className={cn(
            "flex flex-1 flex-col items-center gap-0.5 py-2 text-xs",
            path.startsWith(href) ? "text-blue-700" : "text-slate-500",
          )}
        >
          <Icon className="h-5 w-5" />
          {label}
        </Link>
      ))}
    </nav>
  );
}
