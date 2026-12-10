import React from 'react';

export default function App() {
  return (
    <div style={{minHeight:'100vh',background:'#f5f1eb',padding:24}}>
      <header style={{background:'#241b16',color:'#fff',padding:25,borderRadius:16}}>
        <h1>☕ Café Brooklyn</h1>
        <p>Bienvenue dans votre espace de gestion</p>
      </header>
      <main style={{marginTop:25}}>
        <h2>Tableau de bord</h2>
        <p style={{marginTop:10}}>Gestion de votre café</p>
      </main>
    </div>
  );
}
