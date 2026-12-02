# 🌱 DirectRoots
### Connecting Farmers, Artisans, and Customers Through an AI-Powered Marketplace

DirectRoots is an AI-powered agricultural and artisan marketplace designed to connect farmers and local artisans directly with customers. The platform aims to reduce unnecessary intermediaries, improve market accessibility, and support transparent, sustainable local commerce.

By combining artificial intelligence, voice navigation, product traceability, and route optimization, DirectRoots provides a digital platform for discovering and purchasing locally sourced products.

---

## 🚀 Key Features

### 🛒 Direct Marketplace
- Direct connection between farmers, artisans, and customers.
- Product browsing, search, filtering, and comparison.
- Product categories, availability, and stock management.
- Farmer and artisan product management.

### 🤖 AI-Powered Intelligence
- **AI Harvest Intelligence:** Provides harvest-related guidance.
- **AI Smart Price Advisor:** Helps farmers understand market price benchmarks.
- **AI Shopping Assistant:** Supports personalized product discovery.
- **AI Recipe-to-Cart:** Helps customers find ingredients for recipes.
- **AI Voice Assistant:** Supports voice-based navigation and assistance.

### 🌾 Farmer-Centric Features
- Dedicated farmer dashboard.
- Product and inventory management.
- Market price guidance using available mandi data.
- QR-based product traceability using producer-recorded information.
- Surplus Rescue Marketplace to promote surplus products.
- Farmer availability status visible to customers.

### 🛍️ Customer Experience
- Dedicated customer dashboard.
- Shopping cart and wishlist.
- Order management and tracking.
- Product reviews and ratings.
- Community group ordering.
- Product comparison and personalized recommendations.
- Notifications and profile management.

### 🌍 Smart Logistics
- Hyperlocal product discovery.
- Dynamic delivery route optimization.
- Distance-based delivery planning.
- Route optimization using the Travelling Salesperson Problem (TSP).

---

## 🧰 Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Styling | Tailwind CSS |
| Backend | Next.js API Routes |
| Database | PostgreSQL, Neon |
| ORM | Prisma |
| Authentication | NextAuth.js |
| AI Integration | Google Gemini API |
| Location Services | OpenCage |
| Payments | Razorpay integration |
| Deployment | Vercel |
| Version Control | Git, GitHub |

---

## 🏗️ Project Structure

```text
DirectRoots/
│
├── directroots-main/
│   ├── app/              # Application pages and API routes
│   ├── components/       # Reusable UI components
│   ├── lib/              # Utilities and business logic
│   ├── prisma/           # Database schema and configuration
│   ├── public/           # Static assets
│   ├── middleware.ts     # Route protection and access control
│   ├── package.json      # Dependencies and scripts
│   └── README.md         # Application documentation
│
└── README.md             # Main repository documentation
```

---

## ⚙️ Getting Started

### Prerequisites

Make sure you have installed:

- Node.js
- npm
- Git
- PostgreSQL database or a Neon database account

### 1. Clone the Repository

```bash
git clone https://github.com/PraveenSeeri/DirectRoots.git
```

### 2. Navigate to the Application Folder

```bash
cd DirectRoots/directroots-main
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create your local environment file using the example:

**Windows Command Prompt:**

```cmd
copy .env.example .env
```

Configure the required environment variables by referring to `.env.example` and the application documentation.

**Important:** Never upload `.env` files, database credentials, API keys, authentication secrets, or other sensitive information to GitHub.

### 5. Configure the Database

- Configure your PostgreSQL database connection.
- Review the Prisma schema and project setup instructions.
- Use only the intended development database for local development.
- Review migration and seed scripts before executing them.

Never run database migrations, resets, or seed scripts against a production database without explicit authorization.

### 6. Run the Development Server

```bash
npm run dev
```

Open the application in your browser:

```text
http://localhost:3000
```

---

## 🔐 Security

DirectRoots incorporates security measures such as:

- Role-based access control for different user types.
- Protected application routes and APIs.
- Server-side validation for important operations.
- Environment-based configuration for sensitive credentials.
- Secure payment verification through the configured payment integration.
- Separation of customer, farmer, artisan, and administrator experiences.

---

## 🎯 Project Objectives

1. Connect farmers and customers directly.
2. Improve access to locally sourced agricultural products.
3. Help farmers make informed pricing decisions.
4. Encourage sustainable and local commerce.
5. Improve accessibility through AI and voice assistance.
6. Support efficient delivery planning.
7. Provide opportunities for local farmers and artisans to reach more customers.

---

## 🔮 Future Scope

- Enhanced multilingual voice interaction.
- Improved AI-based agricultural recommendations.
- Expansion to more farmers, artisans, and regional markets.
- Advanced logistics and delivery integration.
- Additional regional agricultural market data sources.
- Improved analytics and personalized recommendations.

---

## 👨‍💻 Development Team

| Name | USN |
|---|---|
| Bhavani Kumbar | 3GN23AI007 |
| Joel | 3GN23AI011 |
| Praveen Seeri | 3GN23AI038 |

**Institution:** Guru Nanak Dev Engineering College, Bidar

---

## 📌 Project Information

| Detail | Information |
|---|---|
| Project Name | DirectRoots |
| Project Domain | Artificial Intelligence, E-Commerce, Agriculture Technology |
| Repository | [PraveenSeeri/DirectRoots](https://github.com/PraveenSeeri/DirectRoots) |
| Application Directory | `directroots-main/` |

---

## 🤝 Contributing

Contributions, suggestions, and feedback are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Make your changes.
4. Test your changes.
5. Submit a pull request with a clear description.

---

## 📄 License

A license has not yet been specified for this repository. Please contact the project maintainers before reusing or distributing the code.

---

<p align="center">

**🌱 DirectRoots**

*Empowering Farmers. Supporting Artisans. Connecting Communities.*

</p>
