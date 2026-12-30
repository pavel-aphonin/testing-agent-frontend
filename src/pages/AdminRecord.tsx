import { Button, Modal } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";

type Props = {
  title: string;
  section: string;
  fields: [string, string | number | null | undefined][];
};

/** A read-only preview. Pass only the fields approved for this table. */
export function AdminRecord({ title, section, fields }: Props) {
  const [open, setOpen] = useState(false);
  const { i18n } = useTranslation();
  const en = i18n.language.startsWith("en");
  return (
    <>
      <button
        className="admin-record-link"
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {title}
      </button>
      {open && (
        <Modal
          open
          centered
          closable={false}
          rootClassName="admin-record"
          width="min(620px, calc(100vw - 32px))"
          title={
            <>
              <small>{section}</small>
              {title}
            </>
          }
          onCancel={() => setOpen(false)}
          footer={
            <Button type="primary" onClick={() => setOpen(false)}>
              {en ? "Close" : "Закрыть"}
            </Button>
          }
        >
          <dl>
            {fields.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value ?? "—"}</dd>
              </div>
            ))}
          </dl>
        </Modal>
      )}
    </>
  );
}
