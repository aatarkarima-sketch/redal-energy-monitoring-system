# REDAL Energy Monitoring System

A web application developed to monitor, analyze, and optimize energy consumption within REDAL installations.

## Project Overview

This project was developed as a Final Year Project (PFE) for the Bachelor's degree in Computer Science, Networks and Multimedia at the Faculty of Sciences and Techniques of Mohammedia.

The application helps REDAL monitor energy consumption in real time, detect anomalies, manage alerts, and generate reports for better decision-making.

---

## Features

### Authentication & Security
- Secure authentication system
- Role-based access control
- Password reset via email

### Dashboard & Monitoring
- Real-time energy monitoring
- Interactive dashboards
- Consumption statistics and trends

### Alert Management
- Threshold-based alerts
- Real-time notifications
- Alert status management

### Installation Management
- Add, update, and delete installations
- Assign installations to agents

### Reports & Exportation
- Export reports in PDF, Excel, and CSV formats

### User Management
- Manage administrators, technical managers, and REDAL agents

---

## User Roles

### Administrator
- Manage users
- Manage installations
- Configure alert thresholds

### Technical Manager
- Analyze global consumption trends
- Manage alerts
- Export reports

### REDAL Agent
- Monitor local installations
- View local alerts
- Track energy consumption

---

## Technologies Used

### Frontend
- Angular
- HTML5
- CSS3
- JavaScript

### Backend
- Django
- Python

### Database
- MySQL

### Real-Time Communication
- WebSocket

### Tools
- Visual Studio Code
- MySQL Workbench
- Postman
- Git & GitHub

---

## System Architecture

The application is based on a modern web architecture:

- Angular for the frontend interface
- Django REST backend
- MySQL database
- WebSocket communication for real-time updates

---

## Screenshots

### Login Interface
![Login](screenshots/login.jpeg)

### Administrator Dashboard
![Admin Dashboard](screenshots/dashboard.jpeg)

### User Management
![Users](screenshots/users.jpeg)

### Installations Management
![Installations](screenshots/installations.jpeg)

### Alerts Interface
![Alerts](screenshots/alerts.jpeg)

### Reports Exportation
![Reports](screenshots/reports.jpeg)

---

## UML Diagrams

The project includes:
- Use Case Diagrams
- Sequence Diagrams
- Class Diagram

---

## Installation

## Backend Setup

```bash
git clone https://github.com/your-username/redal-energy-monitoring.git
cd backend
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Run server:

```bash
python manage.py runserver
```

---

## Frontend Setup

Go to frontend folder:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

Run Angular application:

```bash
ng serve
```

Open browser:

```bash
http://localhost:4200
```

---

## Database

- MySQL database
- Configure database settings inside:

```bash
settings.py
```

---

## Future Improvements

- Mobile application version
- AI-based anomaly detection
- Advanced analytics dashboard
- Cloud deployment
- IoT integration

---

## Author

Final Year Project developed by:
- KARIMA AATAR
- [Your teammate names]

Faculty of Sciences and Techniques of Mohammedia

---

## License

This project is for educational and academic purposes.
