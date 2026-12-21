import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { ExtensionBanner } from '@/components/ExtensionBanner';

const STORAGE_KEY = 'pulso.aviso-extension-cerrado';

describe('ExtensionBanner', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    document.documentElement.removeAttribute('data-aviso-extension-incompatible');
  });

  it('el enlace lleva los UTM del aviso para medir las visitas en la Chrome Web Store', () => {
    render(<ExtensionBanner />);

    const url = new URL(
      screen.getByRole('link', { name: 'Pulso UF y Dólar' }).getAttribute('href') ?? '',
    );
    expect(url.searchParams.get('utm_source')).toBe('pulso');
    expect(url.searchParams.get('utm_medium')).toBe('web');
    expect(url.searchParams.get('utm_campaign')).toBe('aviso-extension');
  });

  it('dice "sin abrir otra pestaña" y no promete "sin abrir el navegador"', () => {
    const { container } = render(<ExtensionBanner />);

    expect(container).toHaveTextContent('sin abrir otra pestaña');
    expect(container).not.toHaveTextContent('sin abrir el navegador');
  });

  it('no se renderiza si el script del layout marco el navegador como incompatible (movil)', () => {
    document.documentElement.setAttribute('data-aviso-extension-incompatible', '');

    render(<ExtensionBanner />);

    expect(screen.queryByRole('link', { name: 'Pulso UF y Dólar' })).not.toBeInTheDocument();
  });

  it('muestra el aviso con un enlace a la ficha de la extension en una pestana nueva', () => {
    render(<ExtensionBanner />);

    const enlace = screen.getByRole('link', { name: 'Pulso UF y Dólar' });
    expect(enlace).toHaveAttribute(
      'href',
      'https://chromewebstore.google.com/detail/pulso-uf-y-d%C3%B3lar/opakpmmcepebnccjjkhkgioopeadgihp?utm_source=pulso&utm_medium=web&utm_campaign=aviso-extension',
    );
    expect(enlace).toHaveAttribute('target', '_blank');
    expect(enlace).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('lleva el atributo que el CSS usa para ocultarlo antes de hidratar si ya estaba cerrado', () => {
    const { container } = render(<ExtensionBanner />);

    expect(container.firstElementChild).toHaveAttribute('data-aviso-extension');
  });

  it('se cierra al hacer click y persiste la eleccion en localStorage', async () => {
    const user = userEvent.setup();
    render(<ExtensionBanner />);

    await user.click(screen.getByRole('button', { name: 'Cerrar aviso' }));

    expect(screen.queryByRole('link', { name: 'Pulso UF y Dólar' })).not.toBeInTheDocument();
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe('1');
  });

  it('no se muestra si el usuario ya lo cerro en una visita anterior', () => {
    window.localStorage.setItem(STORAGE_KEY, '1');
    render(<ExtensionBanner />);

    expect(screen.queryByRole('link', { name: 'Pulso UF y Dólar' })).not.toBeInTheDocument();
  });
});
