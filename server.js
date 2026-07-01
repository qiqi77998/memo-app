// ===== server.js - 后端服务器 =====
const express = require("express");
const path = require("path");
const bcrypt = require("bcryptjs");
const initDB = require("./database");

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ========== 用户 API ==========

// POST /api/register - 注册
app.post("/api/register", async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: "用户名和密码不能为空" });
    }
    if (password.length < 3) {
      return res.status(400).json({ error: "密码至少3位" });
    }

    const db = await initDB();

    // 检查用户名是否已存在 — sql.js 需要手动拼接
    const allUsers = db.exec("SELECT id, username FROM users");
    const userRows = allUsers[0]?.values || [];
    const exists = userRows.some((r) => r[1] === username);
    if (exists) {
      return res.status(409).json({ error: "用户名已被注册" });
    }

    // 密码加密存储
    const hashedPassword = await bcrypt.hash(password, 10);
    db.run(`INSERT INTO users (username, password) VALUES ('${username.replace(/'/g, "''")}', '${hashedPassword.replace(/'/g, "''")}')`);

    // 保存数据库
    const data = db.export();
    require("fs").writeFileSync(require("path").join(__dirname, "data.db"), Buffer.from(data));

    res.json({ success: true, message: "注册成功" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "服务器错误" });
  }
});

// POST /api/login - 登录
app.post("/api/login", async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: "用户名和密码不能为空" });
    }

    const db = await initDB();
    const result = db.exec("SELECT id, username, password FROM users WHERE username = ?", {
      bind: [username],
    });

    const rows = result[0]?.values || [];
    if (rows.length === 0) {
      return res.status(401).json({ error: "用户名或密码错误" });
    }

    const user = { id: rows[0][0], username: rows[0][1], password: rows[0][2] };
    const match = await bcrypt.compare(password, user.password);

    if (!match) {
      return res.status(401).json({ error: "用户名或密码错误" });
    }

    res.json({ success: true, user: { id: user.id, username: user.username } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "服务器错误" });
  }
});

// ========== 笔记 API ==========

// GET /api/notes - 获取某用户的笔记列表
app.get("/api/notes", async (req, res) => {
  try {
    const userId = parseInt(req.query.user_id);
    if (!userId) return res.status(400).json({ error: "缺少 user_id" });

    const db = await initDB();
    const result = db.exec(
      "SELECT id, title, content, done, created_at FROM notes WHERE user_id = ? ORDER BY created_at DESC",
      { bind: [userId] }
    );

    const rows = result[0]?.values || [];
    const notes = rows.map((row) => ({
      id: row[0],
      title: row[1],
      content: row[2],
      done: row[3] === 1,
      createdAt: row[4],
    }));

    res.json(notes);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "服务器错误" });
  }
});

// POST /api/notes - 新增笔记
app.post("/api/notes", async (req, res) => {
  try {
    const { user_id, title, content } = req.body;
    if (!user_id || !title) {
      return res.status(400).json({ error: "缺少 user_id 或 title" });
    }

    const db = await initDB();
    db.run("INSERT INTO notes (user_id, title, content) VALUES (?, ?, ?)", {
      bind: [user_id, title, content || ""],
    });

    const data = db.export();
    require("fs").writeFileSync(require("path").join(__dirname, "data.db"), Buffer.from(data));

    res.json({ success: true, message: "笔记已添加" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "服务器错误" });
  }
});

// PUT /api/notes/:id - 更新笔记（标题/内容/切换状态）
app.put("/api/notes/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { title, content, done } = req.body;

    const db = await initDB();

    if (done !== undefined) {
      // 切换完成状态
      db.run("UPDATE notes SET done = ? WHERE id = ?", { bind: [done ? 1 : 0, id] });
    }
    if (title !== undefined && content !== undefined) {
      db.run("UPDATE notes SET title = ?, content = ? WHERE id = ?", { bind: [title, content, id] });
    }

    const data = db.export();
    require("fs").writeFileSync(require("path").join(__dirname, "data.db"), Buffer.from(data));

    res.json({ success: true, message: "笔记已更新" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "服务器错误" });
  }
});

// DELETE /api/notes/:id - 删除笔记
app.delete("/api/notes/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);

    const db = await initDB();
    db.run("DELETE FROM notes WHERE id = ?", { bind: [id] });

    const data = db.export();
    require("fs").writeFileSync(require("path").join(__dirname, "data.db"), Buffer.from(data));

    res.json({ success: true, message: "笔记已删除" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "服务器错误" });
  }
});

// ========== 启动 ==========
async function start() {
  await initDB();
  app.listen(PORT, () => {
    console.log(`✅ 七七备忘录启动`);
    console.log(`   http://localhost:${PORT}`);
  });
}

start();
