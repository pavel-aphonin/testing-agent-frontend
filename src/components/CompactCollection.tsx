import { MoreOutlined } from "@ant-design/icons";
import { Button } from "antd";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useWorkspaceStore } from "@/store/workspace";

type CollectionProps = {
  title: string;
  subtitle: string;
  target: string;
  action: string;
  filtered: boolean;
  children: ReactNode;
};

export function CompactCollection({
  title,
  subtitle,
  target,
  action,
  filtered,
  children,
}: CollectionProps) {
  const ws = useWorkspaceStore((s) => s.current);
  const { i18n } = useTranslation();
  const en = i18n.language.startsWith("en");
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (filtered) setExpanded(true);
  }, [filtered]);
  return (
    <section className="mk-collection" data-expanded={expanded}>
      <header className="mk-short-header">
        <h1>{title}</h1>
        <Button
          type="text"
          icon={<MoreOutlined />}
          aria-label={en ? "Manage and filter" : "Управление и фильтры"}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        />
        <p>{subtitle}</p>
        {ws && <h2>{ws.name}</h2>}
      </header>
      {children}
      <footer className="mk-short-footer">
        <Link to={target}>{action}</Link>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event("markov:navigation"))}
        >
          {en ? "All sections" : "Все разделы"}
        </button>
      </footer>
    </section>
  );
}
