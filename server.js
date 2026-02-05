// Importation des dépendances
import express from "express";
import cors from "cors";
import bcrypt from "bcrypt"
import jwt from "jsonwebtoken"
import "dotenv/config";
import mysql from 'mysql2/promise';

// Initialisation de l'application Express
const app = express();

// Middleware pour parser le JSON
app.use(express.json());

// Utiliser le module cors déjà importé en haut du fichier
app.use(cors());

// Connexion à la base de données MySQL
const connection = await mysql.createConnection({
    host: 'localhost',
    user: 'todo-admin',
    password: 'todo-password',
    database: 'todolist_db',
});

// Route racine - Message de bienvenue
app.get('/', (req, res) => {
    res.json({ message: "Bienvenue sur l'API ToDo" });
});

// API AUTH
// ========================
// POST /api/register
// ========================
app.post("/api/register", async (req, res) => {
    const { email, password } = req.body;

    // Vérifier que les champs sont remplis
    if (!email || !password) {
        return res.status(400).json({ message: "Email et mot de passe requis" });
    }

    // Vérifier si l'utilisateur existe déjà
    // const existingUser = users.find((u) => u.email === email);
    // if (existingUser) {
    //     return res.status(409).json({ message: "Cet email est déjà utilisé" });
    // }


    // Hasher le mot de passe avec bcrypt
    const hashedPassword = await bcrypt.hash(password, 10);

    // Requête d'insertion du nouvel utilisateur
    const insertSql = `
    INSERT INTO users (email, password, created_at)
    VALUES (?, ?, NOW())
`;

    // Exécution de l'insertion
    const [result] = await connection.execute(insertSql, [
        email,
        hashedPassword
    ]);

    // Vérification de l'insertion
    if (result.affectedRows !== 1) {
        return res.status(500).json({
            message: "Erreur lors de la création du compte"
        });
    }


    // Stocker l'utilisateur
    // const newUser = { id: users.length + 1, email, password: hashedPassword };
    // users.push(newUser);

    res.status(201).json({ message: "Utilisateur créé", user: { id: newUser.id, email: newUser.email } });
});

// ========================
// POST /api/login
// ========================
app.post("/api/login", async (req, res) => {
    const { email, password } = req.body;

    // Chercher l'utilisateur
    const user = users.find((u) => u.email === email);
    if (!user) {
        return res.status(401).json({ message: "Email ou mot de passe incorrect" });
    }

    // Comparer le mot de passe avec le hash
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
        return res.status(401).json({ message: "Email ou mot de passe incorrect" });
    }

    // ==============================
    // jwt.sign(payload, secretKey, options)
    // Crée un token JWT signé
    // ==============================
    const token = jwt.sign(
        { id: user.id, email: user.email },  // payload (données dans le token)
        SECRET_KEY,                            // clé secrète pour signer
        { expiresIn: "1h" }                    // options : expire dans 1 heure
    );

    res.json({ message: "Connexion réussie", token });
});
// ========================
// Middleware d'autorisation
// ========================
function authenticateToken(req, res, next) {

    // Récupérer le header Authorization: "Bearer <token>"
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) {
        return res.status(401).json({ message: "Token manquant" });
    }

    // ==============================
    // jwt.verify(token, secretKey, callback)
    // Vérifie et décode le token
    // ==============================
    jwt.verify(token, SECRET_KEY, (err, decoded) => {
        if (err) {
            return res.status(403).json({ message: "Token invalide ou expiré" });
        }

        // Le payload décodé est disponible dans decoded
        req.user = decoded;
        next();
    });
}

//=================================================================//

// API TODOS
// GET /api/todos - Récupère toutes les tâches
app.get('/api/todos', async (req, res) => {
    try {
        const [results] = await connection.query('SELECT * FROM todos');

        res.json({ message: "Liste des tâches", data: results });
    } catch (err) {
        console.log(err);
        res.status(500).json({ message: "Erreur serveur", error: err.message });
    }
});

// POST /api/todos - Ajoute une nouvelle tâche
app.post('/api/todos', async (req, res) => {
    try {
        const sql = 'INSERT INTO `todos`(`text`, `completed`) VALUES (?, ?)';

        // Validation des paramètres
        if (!req.body.text) {
            return res.status(400).json({ message: "Le champ 'text' est requis" });
        }

        // Permettre l'envoi d'une tâche sans le champ completed qui est défini à false par défaut s'il n'est pas soumis dans la requête
        // if (!req.body.completed) {
        //     return res.status(400).json({ message: "Le champ 'completed' est requis" });
        // }

        const values = [req.body.text, req.body.completed || false];

        const [result] = await connection.execute(sql, values);

        res.status(201).json({
            message: "Tâche créée avec succès",
            data: { id: result.insertId, text: req.body.text, completed: req.body.completed || false }
        });
    } catch (err) {
        console.log(err);
        res.status(500).json({ message: "Erreur serveur", error: err.message });
    }
});

// PUT /api/todos/:id - Modifier une tâche existante
app.put('/api/todos/:id', async (req, res) => {
    try {
        const sql = 'UPDATE `todos` SET `text` = ?, `completed` = ? WHERE `id` = ?';

        if (!req.body.text) {
            return res.status(400).json({ message: "Le champ 'text' est requis" });
        }

        if (req.body.completed === undefined) {
            return res.status(400).json({ message: "Le champ 'completed' est requis" });
        }

        const values = [req.body.text, req.body.completed, req.params.id];

        const [result] = await connection.execute(sql, values);

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: "Tâche non trouvée" });
        }

        res.json({
            message: "Tâche modifiée avec succès",
            data: { id: Number(req.params.id), text: req.body.text, completed: req.body.completed }
        });
    } catch (err) {
        console.log(err);
        res.status(500).json({ message: "Erreur serveur", error: err.message });
    }
});

// DELETE /api/todos/:id - Supprimer une tâche par son ID
app.delete('/api/todos/:id', async (req, res) => {
    try {
        const sql = 'DELETE FROM `todos` WHERE `id` = ?';

        const [result] = await connection.execute(sql, [req.params.id]);

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: "Tâche non trouvée" });
        }

        res.json({ message: "Tâche supprimée avec succès" });
    } catch (err) {
        console.log(err);
        res.status(500).json({ message: "Erreur serveur", error: err.message });
    }
});

// Démarrage du serveur
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`Serveur démarré sur : http://localhost:${PORT}`);
});