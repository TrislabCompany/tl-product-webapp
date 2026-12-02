import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useCan } from "@trislabcompany/framework-ui";
import { createItem, deleteItem, listItems, MANAGE_ITEMS, updateItem, type Item } from "./api";

// The sample feature: a list of items for everyone and, for a user who may manage
// items (a staff member), a form that adds one and a form per item that renames it. Replace it
// with the product's own features.
export default function ItemsPage() {
  const { t } = useTranslation("items");
  const canChange = useCan(MANAGE_ITEMS);
  const [items, setItems] = useState<Item[]>();
  const [error, setError] = useState<string>();
  const [name, setName] = useState("");

  useEffect(() => {
    listItems().then(setItems, (e: Error) => setError(e.message));
  }, []);

  const run = async (action: () => Promise<void>) => {
    setError(undefined);
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const add = (event: FormEvent) => {
    event.preventDefault();
    run(async () => {
      const item = await createItem(name.trim());
      setItems((current) => [...(current ?? []), item]);
      setName("");
    });
  };

  const save = (item: Item) =>
    run(async () => {
      const saved = await updateItem(item);
      setItems((current) => current?.map((i) => (i.id === saved.id ? saved : i)));
    });

  const remove = (id: number) =>
    run(async () => {
      await deleteItem(id);
      setItems((current) => current?.filter((i) => i.id !== id));
    });

  return (
    <>
      <h1>{t("title")}</h1>
      {error && <p role="alert">{error}</p>}
      {canChange ? (
        <form onSubmit={add} className="add">
          <label htmlFor="new-item">{t("newItem")}</label>
          <input id="new-item" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} required />
          <button type="submit" disabled={!name.trim()}>
            {t("add")}
          </button>
        </form>
      ) : (
        <p>{t("readOnly")}</p>
      )}
      {items === undefined ? (
        !error && <p>Loading…</p>
      ) : items.length === 0 ? (
        <p>{t("empty")}</p>
      ) : (
        <ul className="items">
          {items.map((item) =>
            canChange ? <ItemRow key={item.id} item={item} onSave={save} onDelete={remove} /> : <li key={item.id}>{item.name}</li>,
          )}
        </ul>
      )}
    </>
  );
}

function ItemRow({
  item,
  onSave,
  onDelete,
}: {
  item: Item;
  onSave: (item: Item) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}) {
  const { t } = useTranslation("items");
  const [name, setName] = useState(item.name);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave({ ...item, name: name.trim() });
  };

  return (
    <li>
      <input
        type="checkbox"
        aria-label={t("doneLabel", { name: item.name })}
        checked={item.done}
        onChange={(e) => onSave({ ...item, done: e.target.checked })}
      />
      <form onSubmit={submit}>
        <input aria-label={t("nameLabel", { name: item.name })} value={name} onChange={(e) => setName(e.target.value)} maxLength={200} required />
        <button type="submit" disabled={!name.trim() || name.trim() === item.name}>
          {t("save")}
        </button>
      </form>
      <button type="button" onClick={() => onDelete(item.id)}>
        {t("delete")}
      </button>
    </li>
  );
}
