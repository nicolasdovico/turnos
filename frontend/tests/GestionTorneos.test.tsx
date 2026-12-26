import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import GestionTorneos from '../components/GestionTorneos';

describe('GestionTorneos', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renderiza el título multideporte y lista los torneos y deportes disponibles del club', async () => {
    global.fetch = vi.fn((url: RequestInfo | URL) => {
      const u = String(url);
      if (u.includes('/api/torneos/deportes-disponibles')) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: [{ nombre: 'Padel', slug: 'padel' }, { nombre: 'Tenis', slug: 'tenis' }] }), { status: 200 })
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            data: [
              {
                id: 1,
                nombre: 'Abierto de Verano',
                slug: 'abierto-verano',
                deporte: 'Tenis',
                modalidad: 'individual',
                sistema_puntuacion: 'sets_games',
                permite_empate: false,
                formato: 'eliminacion_directa',
                max_equipos: 8,
                precio_inscripcion: 15000,
                estado: 'inscripcion',
                equipos_count: 2,
              },
            ],
          }),
          { status: 200 }
        )
      );
    }) as typeof fetch;

    render(<GestionTorneos subdomain="club-multi" token="test-token" />);

    expect(screen.getByText(/Gestor de Torneos/i)).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByText('Abierto de Verano')).toBeTruthy();
      expect(screen.getByText(/Padel, Tenis/i)).toBeTruthy();
    });
  });

  it('muestra error en rojo y no cierra el modal si falla la baja por billetera virtual', async () => {
    global.fetch = vi.fn((url: RequestInfo | URL, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/api/torneos/deportes-disponibles')) {
        return Promise.resolve(new Response(JSON.stringify({ data: [{ nombre: 'Padel', slug: 'padel' }] }), { status: 200 }));
      }
      if (u.endsWith('/api/torneos')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [{ id: 1, nombre: 'Copa Test', slug: 'copa-test', deporte: 'Padel', modalidad: 'parejas', sistema_puntuacion: 'sets_games', permite_empate: false, formato: 'eliminacion_directa', max_equipos: 8, precio_inscripcion: 15000, estado: 'inscripcion', equipos_count: 1 }],
            }),
            { status: 200 }
          )
        );
      }
      if (u.endsWith('/api/torneos/1')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                id: 1,
                nombre: 'Copa Test',
                slug: 'copa-test',
                deporte: 'Padel',
                modalidad: 'parejas',
                sistema_puntuacion: 'sets_games',
                permite_empate: false,
                formato: 'eliminacion_directa',
                max_equipos: 8,
                precio_inscripcion: 15000,
                estado: 'inscripcion',
                equipos: [{ id: 10, nombre: 'Pareja 1', estado_pago: 'pagado', monto_pagado: 15000, capitan_id: null, puntos: 0, partidos_jugados: 0, partidos_ganados: 0, partidos_empatados: 0, partidos_perdidos: 0, sets_favor: 0, sets_contra: 0, diferencia_sets: 0 }],
                partidos: [],
              },
            }),
            { status: 200 }
          )
        );
      }
      if (u.includes('/api/torneos/equipos/10/baja') && init?.method === 'POST') {
        return Promise.resolve(
          new Response(
            JSON.stringify({ message: 'No es posible realizar la baja ni acreditar el dinero en billetera virtual porque no existe un usuario registrado con ese email.' }),
            { status: 422 }
          )
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ data: [] }), { status: 200 }));
    }) as typeof fetch;

    render(<GestionTorneos subdomain="club-multi" token="test-token" />);

    const btnAdmin = await screen.findByRole('button', { name: /Administrar/i });
    fireEvent.click(btnAdmin);

    const btnBaja = await screen.findByRole('button', { name: /Dar de baja/i }, { timeout: 3000 });
    fireEvent.click(btnBaja);

    const radioBilletera = await screen.findByLabelText(/Acreditar a Billetera Virtual/i);
    fireEvent.click(radioBilletera);

    const inputEmail = await screen.findByPlaceholderText(/Email del usuario registrado/i);
    fireEvent.change(inputEmail, { target: { value: 'noexiste@test.com' } });

    const btnConfirmar = screen.getByRole('button', { name: /Confirmar Baja/i });
    fireEvent.click(btnConfirmar);

    await waitFor(() => {
      expect(screen.getByText(/No es posible realizar la baja ni acreditar el dinero en billetera virtual/i)).toBeTruthy();
    });
  });
});
