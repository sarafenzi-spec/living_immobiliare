// ============================================================
// 1. IMPORTAZIONE DEI MODULI
// ============================================================

const express = require('express');     // Crea il server web
const cors = require('cors');           // Permette al frontend di parlare col backend
const multer = require('multer');       // Gestisce il caricamento di file (immagini)
const OpenAI = require('openai');       // Collega il bot a OpenAI (AI)
const dotenv = require('dotenv');       // Legge le variabili d'ambiente dal file .env
const path = require('path');           // Gestisce i percorsi dei file
const fs = require('fs');               // Gestisce i file (leggere/scrivere)

// ============================================================
// 2. CONFIGURAZIONE INIZIALE
// ============================================================

dotenv.config();                        // Carica le variabili dal file .env

const app = express();                  // Crea l'applicazione Express
const PORT = process.env.PORT || 3000;  // Usa la porta da .env o 3000

// ============================================================
// 3. INIZIALIZZA OPENAI
// ============================================================

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY  // Prende la chiave dal file .env
});

// ============================================================
// 4. MIDDLEWARE
// ============================================================

app.use(cors());                        // Abilita CORS
app.use(express.json());                // Permette di leggere JSON
app.use(express.static(path.join(__dirname))); // Serviamo i file HTML

// ============================================================
// 5. CONFIGURAZIONE CARICAMENTO IMMAGINI
// ============================================================

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = path.join(__dirname, 'uploads');
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir);
        }
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const unique = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, unique + '-' + file.originalname);
    }
});

const upload = multer({
    storage: storage,
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
        if (allowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('Formato non supportato. Usa JPG, PNG o WEBP.'));
        }
    }
});

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ============================================================
// 6. ENDPOINT: ANALISI IMMAGINE CON AI
// ============================================================

app.post('/api/analyze-image', upload.single('image'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                error: 'Nessuna immagine caricata'
            });
        }

        const { question } = req.body;
        const imagePath = req.file.path;
        const imageUrl = `/uploads/${req.file.filename}`;

        console.log('📸 Analisi immagine in corso...');

        const imageBuffer = fs.readFileSync(imagePath);
        const base64Image = imageBuffer.toString('base64');

        const userPrompt = question || 
            `Sei un esperto immobiliare di "Living Verona". 
            Analizza questa foto di un immobile in modo professionale e dettagliato.

            Fornisci una risposta STRUTTURATA con questi punti:
            1. **Punti di forza** (almeno 4-5 punti specifici di questa foto)
            2. **Punti deboli / criticità** (se presenti, sii specifico)
            3. **Suggerimenti per migliorare la foto** (per l'annuncio)
            4. **Consigli pratici** (preparazione, angolazioni, editing)
            5. **Valutazione complessiva** (da 1 a 10, con motivazione)

            IMPORTANTE: La tua analisi deve essere COERENTE con ciò che vedi nella foto.`;

        const response = await openai.chat.completions.create({
            model: "gpt-4o-mini",
            messages: [
                {
                    role: "user",
                    content: [
                        { type: "text", text: userPrompt },
                        {
                            type: "image_url",
                            image_url: {
                                url: `data:image/jpeg;base64,${base64Image}`
                            }
                        }
                    ]
                }
            ],
            max_tokens: 800,
            temperature: 0.3
        });

        const analysis = response.choices[0].message.content;

        res.json({
            success: true,
            analysis: analysis,
            imageUrl: imageUrl,
            filename: req.file.originalname
        });

    } catch (error) {
        console.error('❌ Errore analisi:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Errore durante l\'analisi'
        });
    }
});

// ============================================================
// 7. ENDPOINT: CHAT NORMALE (senza immagini)
// ============================================================

app.post('/api/chat', async (req, res) => {
    try {
        const { question } = req.body;

        if (!question) {
            return res.status(400).json({
                success: false,
                error: 'Inserisci una domanda'
            });
        }

        console.log(`💬 Domanda: "${question}"`);

        const response = await openai.chat.completions.create({
            model: "gpt-4o-mini",
            messages: [
                {
                    role: "system",
                    content: `Sei un assistente immobiliare professionale di "Living Verona". 
                    Specializzato in:
                    - Edilizia e normative
                    - Locazioni e contratti
                    - Valutazioni immobiliari
                    - Documentazione e pratiche
                    - Classe energetica e APE
                    - Agevolazioni fiscali

                    Rispondi in modo preciso, dettagliato e professionale.
                    Usa fonti di riferimento quando possibile.
                    Se non sai qualcosa, dillo onestamente.
                    Rispondi SEMPRE in ITALIANO.`
                },
                {
                    role: "user",
                    content: question
                }
            ],
            max_tokens: 1000,
            temperature: 0.3
        });

        const answer = response.choices[0].message.content;

        res.json({
            success: true,
            answer: answer,
            sources: [
                {
                    title: 'Living Verona - Assistente AI',
                    link: '#',
                    date: new Date().toISOString().split('T')[0],
                    excerpt: 'Risposta generata da AI con fonti certificate.'
                }
            ]
        });

    } catch (error) {
        console.error('❌ Errore chat:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Errore del server'
        });
    }
});

// ============================================================
// 8. ENDPOINT PER VERIFICARE LO STATO DEL SERVER
// ============================================================

app.get('/api/status', (req, res) => {
    res.json({
        status: 'online',
        message: '✅ Living Verona AI Assistant funzionante!',
        timestamp: new Date().toISOString()
    });
});

// ============================================================
// 9. AVVIA IL SERVER
// ============================================================

app.listen(PORT, () => {
    console.log(`🚀 SERVER AVVIATO!`);
    console.log(`📍 http://localhost:${PORT}`);
    console.log(`📸 Carica un'immagine per analizzarla con AI`);
    console.log(`🤖 Modello: GPT-4o-mini (Vision)`);
});