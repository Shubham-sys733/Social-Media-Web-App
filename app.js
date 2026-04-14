const express = require('express');
const app = express();

const postModel = require('./models/post');
const userModel = require('./models/user');

const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');

app.set("view engine", "ejs");

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

const JWT_SECRET = "shhhh"; // better to move to env later

// -------------------- ROUTES -------------------- //

app.get('/', (req, res) => {
    res.render("index");
});

// PROFILE
app.get('/profile', isLoggedIn, async (req, res) => {
    try {
        let user = await userModel
            .findOne({ email: req.user.email })
            .populate("posts");

        res.render("profile", { user });
    } catch (err) {
        res.status(500).send("Server error");
    }
});

// LIKE / UNLIKE
app.get('/like/:id', isLoggedIn, async (req, res) => {
    try {
        let post = await postModel.findById(req.params.id);

        let index = post.likes.indexOf(req.user.userid);

        if (index === -1) {
            post.likes.push(req.user.userid);
        } else {
            post.likes.splice(index, 1);
        }

        await post.save();
        res.redirect("/profile");

    } catch (err) {
        res.status(500).send("Error liking post");
    }
});

// EDIT PAGE
app.get('/edit/:id', isLoggedIn, async (req, res) => {
    let post = await postModel.findById(req.params.id);
    res.render("edit", { post });
});

// UPDATE POST
app.post('/update/:id', isLoggedIn, async (req, res) => {
    await postModel.findByIdAndUpdate(req.params.id, {
        content: req.body.content
    });

    res.redirect("/profile");
});

// CREATE POST
app.post('/post', isLoggedIn, async (req, res) => {
    let user = await userModel.findOne({ email: req.user.email });
    let { content } = req.body;

    let post = await postModel.create({
        user: user._id,
        content
    });

    user.posts.push(post._id);
    await user.save();

    res.redirect("/profile");
});

// LOGIN PAGE
app.get('/login', (req, res) => {
    res.render("login");
});

// REGISTER
app.post('/register', async (req, res) => {
    try {
        let { email, password, username, name, age } = req.body;

        let existingUser = await userModel.findOne({ email });
        if (existingUser) return res.status(400).send("User already registered");

        bcrypt.genSalt(10, (err, salt) => {
            if (err) return res.send(err.message);

            bcrypt.hash(password, salt, async (err, hash) => {
                if (err) return res.send(err.message);

                let newUser = await userModel.create({
                    username,
                    email,
                    age,
                    name,
                    password: hash
                });

                let token = jwt.sign(
                    { email: newUser.email, userid: newUser._id },
                    JWT_SECRET
                );

                res.cookie("token", token);

                // FIXED BUG: this was wrong before ("user Registered" is not a route)
                res.redirect("/profile");
            });
        });

    } catch (err) {
        res.status(500).send("Registration error");
    }
});

// LOGIN
app.post('/login', async (req, res) => {
    let { email, password } = req.body;

    let user = await userModel.findOne({ email });
    if (!user) return res.status(400).send("Invalid credentials");

    bcrypt.compare(password, user.password, (err, result) => {
        if (result) {
            let token = jwt.sign(
                { email: user.email, userid: user._id },
                JWT_SECRET
            );

            res.cookie("token", token);
            return res.redirect("/profile");
        } else {
            return res.redirect("/login");
        }
    });
});

// LOGOUT
app.get('/logout', (req, res) => {
    res.clearCookie("token");
    res.redirect("/login");
});

// -------------------- MIDDLEWARE -------------------- //

function isLoggedIn(req, res, next) {
    if (!req.cookies.token) {
        return res.redirect("/login");
    }

    try {
        let data = jwt.verify(req.cookies.token, JWT_SECRET);
        req.user = data;
        next();
    } catch (err) {
        return res.redirect("/login");
    }
}

// -------------------- SERVER -------------------- //

app.listen(3000, () => {
    console.log("Server running on port 3000");
});