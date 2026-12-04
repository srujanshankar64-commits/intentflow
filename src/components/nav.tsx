"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./icon";
const items = [["", "Search Workspace", "search"], ["benchmark", "Benchmark Lab", "benchmark"], ["intent", "AI Intent Search", "intent"], ["synonyms", "Synonym Management", "synonyms"], ["analytics", "Search Analytics", "analytics"], ["developer", "API Playground", "code"], ["memory", "Personal Memory", "memory"], ["settings", "Settings", "settings"]];
export function WorkspaceNav() {
  const path = usePathname();
  return <nav aria-label="Workspace" className="workspace-nav">{items.map(([slug, label, icon]) => {
    const href = `/workspace${slug ? `/${slug}` : ""}`;
    return <Link key={href} href={href} aria-current={path === href ? "page" : undefined}><Icon name={icon} /><span>{label}</span></Link>;
  })}</nav>;
}
