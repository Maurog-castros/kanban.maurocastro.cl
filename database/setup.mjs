import mysql from "mysql2/promise";
import { readFile } from "node:fs/promises";
import { randomBytes, randomUUID } from "node:crypto";
const e = process.env;
const db = await mysql.createConnection({
  host: e.IPDB,
  user: e.DBUSER,
  password: e.DBPASS,
  database: e.DBNAME,
});
const uid = () => randomBytes(13).toString("hex");
try {
  const [[user]] = await db.execute(
    "SELECT id FROM users WHERE email=? AND status='active'",
    [e.ALLOWED_GOOGLE_EMAILS],
  );
  if (!user) throw Error("Se requiere un propietario activo");
  for (const sql of (
    await readFile(
      new URL("./migrations/003_board.sql", import.meta.url),
      "utf8",
    )
  ).split(";")) {
    if (sql.trim()) await db.query(sql);
  }
  await db.beginTransaction();
  const [[existing]] = await db.execute(
    "SELECT id FROM workspaces WHERE owner_id=? FOR UPDATE",
    [user.id],
  );
  if (!existing) {
    const [w] = await db.execute(
      "INSERT INTO workspaces(public_id,owner_id,name,slug) VALUES(?,?,'Mi espacio',?)",
      [uid(), user.id, uid()],
    );
    await db.execute(
      "INSERT INTO workspace_members(workspace_id,user_id,role) VALUES(?,?,'owner')",
      [w.insertId, user.id],
    );
    for (const [slug, name, color, description] of [
      ["producto", "Producto 2027", "violet", "Roadmap y prioridades"],
      ["operaciones", "Operaciones", "ocean", "Procesos semanales"],
      ["personal", "Mi semana", "sunset", "Enfoque personal"],
      ["ideas", "Ideas y oportunidades", "mint", "Bandeja de exploración"],
    ]) {
      const [b] = await db.execute(
        "INSERT INTO boards(public_id,workspace_id,owner_id,slug,name,background_value,description) VALUES(?,?,?,?,?,?,?)",
        [uid(), w.insertId, user.id, slug, name, color, description],
      );
      await db.execute(
        "INSERT INTO board_members(board_id,user_id,role) VALUES(?,?,'owner')",
        [b.insertId, user.id],
      );
      for (const [i, title] of [
        "Ideas",
        "Por hacer",
        "En curso",
        "En revisión",
        "Hecho",
      ].entries())
        await db.execute(
          "INSERT INTO board_lists(id,board_id,title,position) VALUES(?,?,?,?)",
          [randomUUID(), b.insertId, title, i],
        );
      if (["producto", "operaciones"].includes(slug))
        await db.execute(
          "INSERT INTO board_stars(user_id,board_id) VALUES(?,?)",
          [user.id, b.insertId],
        );
    }
  }
  await db.commit();
  console.log(
    (
      await db.query(
        "SELECT slug,count(l.id) lists FROM boards b LEFT JOIN board_lists l ON l.board_id=b.id GROUP BY slug",
      )
    )[0],
  );
} finally {
  await db.end();
}
