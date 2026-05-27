const { test, expect } = require('@playwright/test');
const { clear } = require('console');
const fs = require('fs');
const path = require('path');

test.setTimeout(90000);

test('Automatización de Banner UNAPEC: Login, Horario y Logout', async ({ page, context }) => {
  // ==========================================
  // 1. CONFIGURACIÓN DE CREDENCIALES
  // ==========================================
  const USUARIO = 'EMAIL_DE_USUARIO'; clear
  const PASSWORD = 'CONTRASEÑA'; 
  
  const URL_LOGIN = 'https://alumnos.unapec.edu.do/StudentSelfService';

  const dirScreenshots = './screenshots';
  if (!fs.existsSync(dirScreenshots)){
      fs.mkdirSync(dirScreenshots);
  }

  console.log('🚀 Iniciando proceso de automatización para UNAPEC...');

  // ==========================================
  // 2. AUTOMATIZAR LOGIN (Flujo Microsoft SSO)
  // ==========================================
  await page.goto(URL_LOGIN);
  
  console.log('Autenticando en portal de Microsoft de UNAPEC...');
  
  await page.waitForSelector('input[type="email"], #i0116');
  await page.fill('input[type="email"], #i0116', USUARIO);
  await page.click('input[type="submit"], #idSIButton9');

  console.log('Introduciendo contraseña...');

  await page.waitForSelector('input[type="password"], #i0118');
  await page.fill('input[type="password"], #i0118', PASSWORD);
  await page.click('input[type="submit"], #idSIButton9');

  console.log('Confirmando pantalla "Stay signed in?"...');
  const botonYes = page.locator('#idSIButton9');
  await botonYes.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
  if (await botonYes.isVisible()) {
      await botonYes.click();
  }

  console.log('Esperando redirección al Autoservicio de Banner...');

  // ==========================================
  // 3. NAVEGAR A CONSULTA DE HORARIO (Manejo de Pestañas y Scroll)
  // ==========================================
  await page.waitForURL('**/StudentSelfService/**', { timeout: 30000 });
  console.log('Sesión iniciada correctamente en el Tablero Principal.');

  const pagePromise = context.waitForEvent('page');

  console.log('Navegando al menú de inscripción (abriendo nueva pestaña)...');
  const menuInscripcion = page.getByText(/Inscripción, horario y planificación|Registration and Planning/i);
  await menuInscripcion.waitFor({ state: 'visible', timeout: 15000 });
  await menuInscripcion.click();

  const nuevaPestana = await pagePromise;
  await nuevaPestana.waitForLoadState();
  console.log('Nueva pestaña de Registro detectada con éxito.');

  console.log('Abriendo información de inscripción...');
  const botonHorario = nuevaPestana.locator('text=/Ver información de inscripción|View Registration Information/i').first();
  await botonHorario.waitFor({ state: 'visible', timeout: 20000 });
  await botonHorario.click();

  // Seleccionando el Periodo con Scroll Forzado
  console.log('Esperando selector visual de periodo Select2...');
  const selectorVisual = nuevaPestana.locator('#s2id_txt_term, .select2-choice');
  await selectorVisual.waitFor({ state: 'visible', timeout: 20000 });
  await selectorVisual.click();
  
  console.log('Esperando la opción MAY-AGO 2026 GRADO con scroll...');
  const opcionMayoAgosto = nuevaPestana.locator('.select2-result-label', { hasText: /MAY-AGO 2026 GRADO/i }).first();
  await opcionMayoAgosto.scrollIntoViewIfNeeded();
  await opcionMayoAgosto.click({ force: true });

  console.log('Cargando registros del horario escolar actualizado...');

  // ==========================================
  // 4. EXTRAER INFORMACIÓN Y GENERAR LOGS
  // ==========================================
  await nuevaPestana.waitForTimeout(3000); 
  
  const selectorFilas = '.ui-widget-content, table tbody tr';
  await nuevaPestana.waitForSelector(selectorFilas, { timeout: 15000 }).catch(() => {
      console.log('El horario tardó en renderizar las filas.');
  });

  let nombreUsuario = USUARIO;
  const saludoEstudiante = page.locator('text=/(Hola|Hello) .*,/i').first();
  if (await saludoEstudiante.isVisible()) {
      const textoSaludo = await saludoEstudiante.innerText();
      nombreUsuario = textoSaludo.replace(/(Hola|Hello) /i, '').replace(',', '').trim();
  }

  let cantidadAsignaturas = await nuevaPestana.locator('table:has-text("NRC") tbody tr, .ui-widget-content a[href*="courseReferenceNumber"]').count();
  if (cantidadAsignaturas === 0) {
      cantidadAsignaturas = await nuevaPestana.locator('table tbody tr').count();
  }

  const nombreImagen = `horario_${USUARIO.split('@')[0]}_${Date.now()}.png`;
  const rutaScreenshot = path.join(dirScreenshots, nombreImagen);
  const absolutaScreenshot = path.resolve(rutaScreenshot);

  await nuevaPestana.screenshot({ path: rutaScreenshot, fullPage: true });

  const datosLog = `
==================================================
LOG DE CONSULTA DE HORARIO - UNAPEC
==================================================
Fecha y Hora: ${new Date().toLocaleString()}
Usuario / Nombre: ${nombreUsuario}
Cantidad de Asignaturas: ${cantidadAsignaturas}
Ruta del Printscreen: ${absolutaScreenshot}
==================================================
`;

  console.log(datosLog);
  fs.writeFileSync('log_ejecucion.txt', datosLog, { flag: 'a' });
  console.log('💾 Datos registrados con éxito en log_ejecucion.txt');

  // ==========================================
  // 5. AUTOMATIZAR LOGOUT SEGURO BYPASS
  // ==========================================
  console.log('Cerrando pestaña de horario...');
  await nuevaPestana.close();

  console.log('Forzando cierre de sesión seguro mediante URL...');
  // Invocamos directamente el endpoint interno que Banner usa para desloguear al estudiante
  await page.goto('https://alumnos.unapec.edu.do/StudentSelfService/ssb/main/logout').catch(() => {});
  
  // Alternativa global por si la sesión principal depende del root
  await page.goto('https://alumnos.unapec.edu.do/StudentSelfService/ssb/logout').catch(() => {});

  await page.waitForTimeout(2000);
  console.log('Automatización finalizada exitosamente de punta a punta.');
});