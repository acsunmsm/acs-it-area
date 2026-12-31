import { bioLabId, foodTechId } from '@/src/lib/eventRegistration';

export function anniversaryWeek(lang) {
  const tr = (es, en) => lang === 'es' ? es : en;
  const lab = tr('Laboratorio A · FQIQ', 'Laboratory A · FQIQ');
  const hall = tr('Auditorio Pons Muzzo', 'Pons Muzzo Auditorium');
  const online = tr('Virtual', 'Online');
  const bio = {
    id: bioLabId,
    title: tr('Taller BioLab · Del almidón al bioplástico', 'BioLab workshop · From starch to bioplastic'),
    time: '10:00–12:00', capacity: 20, place: lab,
  };
  return [
    {
      title: tr('Taller y webinar', 'Workshop and webinar'),
      sessions: [
        {
          ...bio, place: online,
          subtitle: tr('Parte I · Fundamentos y sostenibilidad', 'Part I · Fundamentals and sustainability'),
          topics: [
            tr('Comparamos los bioplásticos con los plásticos de un solo uso.', 'Compare bioplastics with single-use plastics.'),
            tr('Estudiamos la amilosa, la amilopectina y la gelatinización del almidón.', 'Explore amylose, amylopectin and starch gelatinization.'),
            tr('Analizamos cómo influyen la glicerina como plastificante y el ácido en el material.', 'Explore how glycerin as a plasticizer and acid affect the material.'),
            tr('Revisamos el diseño experimental y las normas de seguridad, y formamos los equipos.', 'Review experimental design and safety guidelines and form teams.'),
          ],
        },
        {
          title: tr('Webinar · Voces de la química', 'Webinar · Voices of chemistry'),
          time: '16:00–18:00', place: online, capacity: 100, certificate: true,
          subtitle: tr('Con el Dr. Rigoberto Hernandez y egresados', 'With Dr. Rigoberto Hernandez and alumni'),
          topics: [
            tr('16:00–17:00 · El Dr. Rigoberto Hernandez, presidente de la ACS, explica cómo la divulgación, el desarrollo profesional y la motivación fortalecen la comunidad científica.', '16:00–17:00 · ACS President Dr. Rigoberto Hernandez discusses how outreach, professional development and motivation strengthen the scientific community.'),
            tr('17:00–18:00 · Egresados de Química, Ingeniería Química e Ingeniería Agroindustrial comparten sus trayectorias y consejos.', '17:00–18:00 · Chemistry, Chemical Engineering and Agroindustrial Engineering alumni share career stories and advice.'),
          ],
        },
      ],
    },
    {
      title: tr('Talleres experimentales', 'Experimental workshops'),
      sessions: [
        {
          ...bio,
          subtitle: tr('Parte II · Síntesis del bioplástico', 'Part II · Bioplastic synthesis'),
          topics: [
            tr('Cinco equipos trabajan con distintas proporciones de glicerina.', 'Five teams work with different proportions of glycerin.'),
            tr('Pesamos, mezclamos y gelatinizamos el almidón de papa con agitación y calor.', 'Weigh, mix and gelatinize potato starch by stirring and heating.'),
            tr('Moldeamos y extendemos las películas sobre papel aluminio.', 'Shape and spread films on aluminum foil.'),
            tr('Secamos las películas en estufa a 50 °C durante cuatro horas.', 'Dry the films in an oven at 50 °C for four hours.'),
          ],
        },
        {
          id: foodTechId,
          title: tr('FoodTech Lab · De la formulación al control de calidad', 'FoodTech Lab · From formulation to quality control'),
          time: '10:00–14:00', place: tr('Planta Piloto de Alimentos · FQIQ', 'Food Pilot Plant · FQIQ'), capacity: 10,
          subtitle: tr('Teoría y práctica de bebidas de fruta', 'Fruit beverages in theory and practice'),
          topics: [
            tr('Estudiamos la formulación, el pH, los °Brix y la acidez titulable.', 'Study formulation, pH, °Brix and titratable acidity.'),
            tr('Modificamos la receta base, pesamos, mezclamos y filtramos.', 'Adapt the base recipe, weigh, mix and filter.'),
            tr('Usamos el potenciómetro y el refractómetro, y titulamos con NaOH.', 'Use a potentiometer and refractometer and titrate with NaOH.'),
            tr('Evaluamos el sabor y ajustamos la relación entre °Brix y acidez.', 'Evaluate flavor and adjust the °Brix to acidity ratio.'),
          ],
        },
      ],
    },
    {
      title: tr('Ceremonia central', 'Main ceremony'),
      sessions: [{
        title: tr('Ceremonia de aniversario', 'Anniversary ceremony'),
        time: '10:00–12:00', place: hall, capacity: 100,
        subtitle: tr('Invitamos a estudiantes, egresados y docentes.', 'Students, alumni and faculty are welcome.'),
        topics: [
          tr('10:00–10:15 · Bienvenida y apertura del capítulo', '10:00–10:15 · Welcome and opening remarks'),
          tr('10:15–10:35 · Trayectoria y logros del capítulo', '10:15–10:35 · Chapter history and milestones'),
          tr('10:35–10:50 · Palabras de las autoridades de la FQIQ y del asesor docente', '10:35–10:50 · Remarks from FQIQ officials and the faculty advisor'),
          tr('10:50–11:20 · Reconocimiento a miembros destacados, egresados y colaboradores', '10:50–11:20 · Recognition of outstanding members, alumni and collaborators'),
          tr('11:20–11:40 · Presentación cultural y artística', '11:20–11:40 · Cultural and artistic performance'),
          tr('11:40–12:00 · Brindis de honor y fotografía oficial', '11:40–12:00 · Toast and official photograph'),
        ],
      }],
    },
    {
      title: tr('Visita técnica', 'Industry visit'),
      sessions: [{
        title: tr('Visita a la planta de Ajinomoto', 'Ajinomoto plant tour'),
        time: '09:00–13:00', place: tr('Encuentro en la explanada de la FQIQ', 'Meet at the FQIQ esplanade'),
        subtitle: tr('Exclusiva para la comunidad UNMSM', 'UNMSM community only'),
        topics: [
          tr('Conoce las instalaciones y los procesos industriales en la planta de Av. Néstor Gambetta 7003, Ventanilla, Callao.', 'Explore industrial processes at the plant on Av. Néstor Gambetta 7003, Ventanilla, Callao.'),
          tr('Es obligatorio llevar el DNI físico y protección solar.', 'Bring your physical DNI and sun protection. Both are required.'),
          tr('Usa pantalón largo. No se permiten faldas, shorts ni bermudas.', 'Wear long pants. Skirts and shorts are not allowed.'),
          tr('Usa zapatos totalmente cerrados y de suela plana. No se permiten sandalias ni tacones.', 'Wear fully enclosed flat shoes. Sandals and heels are not allowed.'),
        ],
      }],
    },
    {
      title: tr('Cierre y congreso', 'Closing day and congress'),
      sessions: [
        {
          ...bio,
          subtitle: tr('Parte III · Evaluación de propiedades', 'Part III · Testing material properties'),
          topics: [
            tr('Evaluamos las películas secas de forma cualitativa y cuantitativa.', 'Evaluate dry films qualitatively and quantitatively.'),
            tr('Medimos flexibilidad, resistencia, transparencia y absorción de agua.', 'Test flexibility, strength, transparency and water absorption.'),
            tr('Comparamos las formulaciones y analizamos el efecto de la glicerina.', 'Compare formulations and analyze the effect of glycerin.'),
            tr('Cerramos el taller con las conclusiones y posibles aplicaciones.', 'Discuss conclusions and potential applications.'),
          ],
        },
        {
          title: tr('Mini congreso estudiantil', 'Student mini-congress'),
          time: '10:00–12:00', place: hall, capacity: 100,
          subtitle: tr('Exposición de proyectos de investigación', 'Student research presentations'),
          topics: [
            tr('Estudiantes de Química, Ingeniería Química e Ingeniería Agroindustrial presentan sus investigaciones oralmente.', 'Chemistry, Chemical Engineering and Agroindustrial Engineering students present their research orally.'),
            tr('Un jurado especializado evalúa el rigor y la claridad con una rúbrica.', 'An expert panel uses a rubric to assess rigor and clarity.'),
            tr('Los participantes reciben preguntas y comentarios científicos.', 'Presenters answer questions and receive scientific feedback.'),
            tr('Premios para los tres mejores proyectos · 1.er lugar S/ 300, 2.º lugar S/ 200 y 3.er lugar S/ 100.', 'Awards for the three best projects · 1st S/ 300, 2nd S/ 200 and 3rd S/ 100.'),
          ],
        },
      ],
    },
  ];
}
