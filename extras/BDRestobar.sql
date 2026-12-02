--
-- PostgreSQL database dump
--

\restrict FkWP8HexjDV1OVVQoeeLlaVwsfIY069i1m7MJ8lfgcJYfqav9YuwXVIXUhjs41T

-- Dumped from database version 18.4
-- Dumped by pg_dump version 18.4

-- Started on 2026-11-19 14:21:36

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- TOC entry 219 (class 1259 OID 98649)
-- Name: acatpro; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.acatpro (
    pacpcodcat character varying(25) NOT NULL,
    cacpestcat boolean,
    cacptipcat character varying(100),
    cacpnomcat character varying(50),
    cacpdescat character varying(100)
);


ALTER TABLE public.acatpro OWNER TO postgres;

--
-- TOC entry 220 (class 1259 OID 98653)
-- Name: aclient; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.aclient (
    pacecodcli character varying(25) NOT NULL,
    cacerazsoc character varying(200),
    cacenitcli character varying(25),
    cacetelcli character varying(25),
    caceestcli boolean,
    cacedircli character varying(200),
    facecodper character varying(25)
);


ALTER TABLE public.aclient OWNER TO postgres;

--
-- TOC entry 221 (class 1259 OID 98659)
-- Name: adetped; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.adetped (
    padpcoddet character varying(25) NOT NULL,
    cadpnotdet character varying(200),
    cadpcandet smallint,
    fadpcodpro character varying(25),
    fadpcodped character varying(25),
    cadpestdet boolean DEFAULT true
);


ALTER TABLE public.adetped OWNER TO postgres;

--
-- TOC entry 222 (class 1259 OID 98664)
-- Name: amesloc; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.amesloc (
    pamlcodmes character varying(25) NOT NULL,
    camlnummes character varying(2),
    camlestmes character varying(100),
    camlactmes boolean,
    camlcapmes character varying(2),
    camldesmes character varying(200)
);


ALTER TABLE public.amesloc OWNER TO postgres;

--
-- TOC entry 223 (class 1259 OID 98668)
-- Name: apedpro; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.apedpro (
    pappcodped character varying(25) NOT NULL,
    cappcanper smallint,
    capptipped character varying(50) DEFAULT 'LOCAL'::character varying,
    cappfecped date DEFAULT CURRENT_DATE,
    capphorped time without time zone DEFAULT CURRENT_TIME,
    cappestcoc character varying(50),
    cappestbar character varying(50),
    capptotpag numeric(9,2),
    fappcodusu character varying(25),
    fappcodcoc character varying(25),
    fappcodbar character varying(25),
    fappcodcaj character varying(25),
    fappcodrep character varying(25),
    fappcodmes character varying(25),
    fappcodcli character varying(25),
    cappactcoc boolean DEFAULT true,
    cappactbar boolean
);


ALTER TABLE public.apedpro OWNER TO postgres;

--
-- TOC entry 224 (class 1259 OID 98676)
-- Name: aperson; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.aperson (
    papscodper character varying(25) NOT NULL,
    capsnumcid character varying(25),
    capsnomper character varying(100),
    capsapepat character varying(50),
    capsapemat character varying(50),
    capsnumcel character varying(20),
    capscorele character varying(100),
    capsestper boolean,
    capsfecnac date,
    capssexper boolean,
    capsdirper character varying(100)
);


ALTER TABLE public.aperson OWNER TO postgres;

--
-- TOC entry 225 (class 1259 OID 98680)
-- Name: aproduc; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.aproduc (
    papdcodpro character varying(25) NOT NULL,
    capdestpro boolean,
    fapdcodcat character varying(25),
    capdnompro character varying(100),
    capddespro character varying(250),
    capdingpro character varying(250),
    capdstopro integer,
    capdpreven numeric(9,2),
    capdfotpro character varying,
    capdfeccre timestamp without time zone,
    capdfecmod timestamp without time zone,
    capdstodia smallint DEFAULT 10
);


ALTER TABLE public.aproduc OWNER TO postgres;

--
-- TOC entry 226 (class 1259 OID 98687)
-- Name: aprovee; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.aprovee (
    papvcodpro character varying(25) NOT NULL,
    capvrazsoc character varying(200),
    capvnitpro character varying(25),
    capvtelpro character varying(25),
    capvestpro boolean,
    capvdirpro character varying(200),
    fapvcodper character varying(25)
);


ALTER TABLE public.aprovee OWNER TO postgres;

--
-- TOC entry 227 (class 1259 OID 98693)
-- Name: arepart; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.arepart (
    parpcodrep character varying(25) NOT NULL,
    carpestrep boolean,
    carpestope character varying(100),
    carptipveh character varying(150),
    farpcodper character varying(25)
);


ALTER TABLE public.arepart OWNER TO postgres;

--
-- TOC entry 228 (class 1259 OID 98697)
-- Name: aususis; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.aususis (
    pauscodusu character varying(25) NOT NULL,
    causestusu boolean,
    causnomlog character varying(100),
    causpasswo character varying,
    causactpas boolean,
    causrolusu character varying(50),
    fauscodper character varying(25)
);


ALTER TABLE public.aususis OWNER TO postgres;

--
-- TOC entry 229 (class 1259 OID 98703)
-- Name: xnumcor; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.xnumcor (
    pxnctipcor character varying(20),
    cxncnumcor numeric(9,0)
);


ALTER TABLE public.xnumcor OWNER TO postgres;

--
-- TOC entry 5080 (class 0 OID 98649)
-- Dependencies: 219
-- Data for Name: acatpro; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.acatpro (pacpcodcat, cacpestcat, cacptipcat, cacpnomcat, cacpdescat) FROM stdin;
acatpro-00000000001	t	COMIDA	PIZZAS	TODA CLASE DE PIZZAS
acatpro-00000000002	t	BEBIDA	GASEOSAS	TODO TIPO DE GASESOSA
\.


--
-- TOC entry 5081 (class 0 OID 98653)
-- Dependencies: 220
-- Data for Name: aclient; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.aclient (pacecodcli, cacerazsoc, cacenitcli, cacetelcli, caceestcli, cacedircli, facecodper) FROM stdin;
\.


--
-- TOC entry 5082 (class 0 OID 98659)
-- Dependencies: 221
-- Data for Name: adetped; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.adetped (padpcoddet, cadpnotdet, cadpcandet, fadpcodpro, fadpcodped, cadpestdet) FROM stdin;
adetped-00000000003		1	aproduc-00000000001	apedpro-00000000002	f
adetped-00000000005		1	aproduc-00000000002	apedpro-00000000003	t
adetped-00000000007		1	aproduc-00000000002	apedpro-00000000005	t
adetped-00000000008		1	aproduc-00000000001	apedpro-00000000006	t
adetped-00000000009		1	aproduc-00000000001	apedpro-00000000007	t
adetped-00000000010		1	aproduc-00000000002	apedpro-00000000008	t
adetped-00000000011		1	aproduc-00000000001	apedpro-00000000009	t
adetped-00000000012		1	aproduc-00000000002	apedpro-00000000009	t
adetped-00000000004		1	aproduc-00000000002	apedpro-00000000002	f
adetped-00000000013	SIN TOMATE	2	aproduc-00000000001	apedpro-00000000010	f
adetped-00000000014	BIEN FRIA	1	aproduc-00000000002	apedpro-00000000010	f
adetped-00000000001		1	aproduc-00000000001	apedpro-00000000001	f
adetped-00000000002		1	aproduc-00000000002	apedpro-00000000001	f
adetped-00000000015		1	aproduc-00000000002	apedpro-00000000011	t
adetped-00000000016		1	aproduc-00000000001	apedpro-00000000011	t
adetped-00000000006		1	aproduc-00000000002	apedpro-00000000004	f
adetped-00000000017		1	aproduc-00000000001	apedpro-00000000012	f
adetped-00000000018		1	aproduc-00000000002	apedpro-00000000012	f
adetped-00000000020		1	aproduc-00000000001	apedpro-00000000013	f
adetped-00000000019		1	aproduc-00000000002	apedpro-00000000013	f
adetped-00000000021		1	aproduc-00000000001	apedpro-00000000014	f
adetped-00000000022		1	aproduc-00000000002	apedpro-00000000014	f
adetped-00000000023		1	aproduc-00000000001	apedpro-00000000015	t
adetped-00000000024		1	aproduc-00000000001	apedpro-00000000016	t
adetped-00000000025		1	aproduc-00000000002	apedpro-00000000016	t
adetped-00000000026		1	aproduc-00000000001	apedpro-00000000017	t
adetped-00000000027		1	aproduc-00000000002	apedpro-00000000017	t
adetped-00000000028		1	aproduc-00000000001	apedpro-00000000018	f
adetped-00000000029		1	aproduc-00000000002	apedpro-00000000018	f
\.


--
-- TOC entry 5083 (class 0 OID 98664)
-- Dependencies: 222
-- Data for Name: amesloc; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.amesloc (pamlcodmes, camlnummes, camlestmes, camlactmes, camlcapmes, camldesmes) FROM stdin;
amesloc-00000000010	10	OCUPADO	t	3	NADA
amesloc-00000000001	1	OCUPADO	t	10	PRIMER PISO
amesloc-00000000002	2	OCUPADO	t	6	CERCA DE LA PUERTA PRINCIPAL
amesloc-00000000003	3	OCUPADO	t	3	PRIMER PISO
amesloc-00000000004	4	OCUPADO	t	6	PRIMER PISO
amesloc-00000000005	5	OCUPADO	t	5	PRIMER PISO
amesloc-00000000006	6	OCUPADO	t	8	PRIMER PISO
amesloc-00000000007	7	OCUPADO	t	8	PRIMER PISO
amesloc-00000000008	8	OCUPADO	t	9	PRIMER PISO
amesloc-00000000009	9	OCUPADO	t	10	PRIMER PISO
amesloc-00000000011	11	LIBRE	t	4	NADA
\.


--
-- TOC entry 5084 (class 0 OID 98668)
-- Dependencies: 223
-- Data for Name: apedpro; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.apedpro (pappcodped, cappcanper, capptipped, cappfecped, capphorped, cappestcoc, cappestbar, capptotpag, fappcodusu, fappcodcoc, fappcodbar, fappcodcaj, fappcodrep, fappcodmes, fappcodcli, cappactcoc, cappactbar) FROM stdin;
apedpro-00000000005	1	LOCAL	2026-11-09	19:29:36	\N	LISTO	30.00	aususis-00000000003	\N	aususis-00000000005	\N	\N	amesloc-00000000009	\N	\N	t
apedpro-00000000003	2	LOCAL	2026-11-01	19:11:30	\N	LISTO	30.00	aususis-00000000002	\N	aususis-00000000005	\N	\N	amesloc-00000000003	\N	\N	t
apedpro-00000000002	2	LOCAL	2026-10-30	07:58:27	ESPERA	ESPERA	80.00	aususis-00000000002	\N	\N	\N	\N	amesloc-00000000002	\N	f	f
apedpro-00000000014	1	LOCAL	2026-11-15	13:59:29	ESPERA	ESPERA	80.00	aususis-00000000002	\N	\N	\N	\N	amesloc-00000000001	\N	f	f
apedpro-00000000015	1	LOCAL	2026-11-15	15:10:19	ESPERA	\N	50.00	aususis-00000000003	\N	\N	\N	\N	amesloc-00000000001	\N	t	\N
apedpro-00000000010	2	LOCAL	2026-11-15	12:24:50	ESPERA	ESPERA	130.00	aususis-00000000003	\N	\N	\N	\N	amesloc-00000000002	\N	f	f
apedpro-00000000016	1	LOCAL	2026-11-17	15:41:07	ESPERA	ESPERA	80.00	aususis-00000000003	\N	\N	\N	\N	amesloc-00000000008	\N	t	t
apedpro-00000000017	1	LOCAL	2026-11-17	15:44:27	ESPERA	ESPERA	80.00	aususis-00000000003	\N	\N	\N	\N	amesloc-00000000010	\N	t	t
apedpro-00000000018	1	LOCAL	2026-11-17	16:54:52	ESPERA	ESPERA	80.00	aususis-00000000002	\N	\N	\N	\N	amesloc-00000000011	\N	f	f
apedpro-00000000008	1	LOCAL	2026-11-10	07:42:49	\N	EN_PREPARACION	30.00	aususis-00000000002	\N	aususis-00000000005	\N	\N	amesloc-00000000004	\N	\N	t
apedpro-00000000009	1	LOCAL	2026-11-11	06:44:53	EN_PREPARACION	EN_PREPARACION	80.00	aususis-00000000002	aususis-00000000006	aususis-00000000005	\N	\N	amesloc-00000000007	\N	t	t
apedpro-00000000001	2	LOCAL	2026-10-30	07:56:25	ESPERA	ESPERA	80.00	aususis-00000000002	\N	\N	\N	\N	amesloc-00000000001	\N	f	f
apedpro-00000000007	4	LOCAL	2026-11-09	21:09:58	EN_PREPARACION	\N	50.00	aususis-00000000002	aususis-00000000006	\N	\N	\N	amesloc-00000000006	\N	t	\N
apedpro-00000000006	3	LOCAL	2026-11-09	21:09:35	EN_PREPARACION	\N	50.00	aususis-00000000002	aususis-00000000006	\N	\N	\N	amesloc-00000000005	\N	t	\N
apedpro-00000000011	1	LOCAL	2026-11-15	12:29:47	LISTO	LISTO	80.00	aususis-00000000002	aususis-00000000006	aususis-00000000005	\N	\N	amesloc-00000000002	\N	t	t
apedpro-00000000004	1	LOCAL	2026-11-09	19:27:54	\N	ESPERA	30.00	aususis-00000000003	\N	\N	\N	\N	amesloc-00000000008	\N	\N	f
apedpro-00000000012	4	LOCAL	2026-11-15	13:30:00	ESPERA	ESPERA	80.00	aususis-00000000002	\N	\N	\N	\N	amesloc-00000000001	\N	f	f
apedpro-00000000013	2	LOCAL	2026-11-15	13:49:53	ESPERA	ESPERA	80.00	aususis-00000000002	\N	\N	\N	\N	amesloc-00000000001	\N	f	f
\.


--
-- TOC entry 5085 (class 0 OID 98676)
-- Dependencies: 224
-- Data for Name: aperson; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.aperson (papscodper, capsnumcid, capsnomper, capsapepat, capsapemat, capsnumcel, capscorele, capsestper, capsfecnac, capssexper, capsdirper) FROM stdin;
aperson-0000000001	12657048	LUIS	CALIZAYA	MOLLO	67999861	CALIZAYALUIS@GMAIL.COM	t	2003-06-16	t	CALLE LUIS ARANCIABIA ENTRE CBBA Y AMELLER
aperson-00000000002	12345671	DANILO	NIEVES	BLAS	74856985	CALIZAYALUIS1624@GMAIL.COM	t	2026-10-15	t	CALLE COCHABAMBA
aperson-00000000003	12345672	LUCAS	MARTINEZ	PARRAGA	74856984	CALIZAYALUIS1624@GMAIL.COM	t	2026-10-08	t	CALLE COCHABAMBA
aperson-00000000004	12345673	MARCELO	JUSTINIANO	TALA	74859609	CALIZAYALUIS1624@GMAIL.COM	t	2026-10-16	t	CALLE COCHABAMBA
aperson-00000000006	12345675	EDUARDO	MORALES	ROJAS	74859685	CALIZAYALUIS1624@GMAIL.COM	t	2026-10-15	t	CALLE COCHABAMBA
aperson-00000000007	12345676	DAVID	MOLLO	CALIZAYA	74859623	CALIZAYALUIS1624@GMAIL.COM	t	2026-10-07	t	CALLE COCHABAMBA
aperson-00000000005	12345674	ELIAS	ZUTARA	ANACHURI	74851254	CALIZAYALUIS1624@GMAIL.COM	t	2026-10-07	t	CALLE COCHABAMBA
aperson-00000000008	12657045	LUIS	DAVID	CALIZAYA	67999861	CALIZAYALUIS1624@GMAIL.COM	t	2003-06-16	t	CALLE COCHABAMBA
\.


--
-- TOC entry 5086 (class 0 OID 98680)
-- Dependencies: 225
-- Data for Name: aproduc; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.aproduc (papdcodpro, capdestpro, fapdcodcat, capdnompro, capddespro, capdingpro, capdstopro, capdpreven, capdfotpro, capdfeccre, capdfecmod, capdstodia) FROM stdin;
aproduc-00000000001	t	acatpro-00000000001	PIZZA ESPECIAL	CON MUCHO QUESO	QUESO, SALSA DE TOMATE, OREGANO	12	50.00		2026-10-30 07:42:43.730617	2026-10-30 07:42:43.730617	20
aproduc-00000000002	t	acatpro-00000000002	COCA COLA 3 LTS	NADA	POR DEFECTO	42	30.00		2026-10-30 07:43:52.220845	2026-10-30 07:43:52.220845	50
\.


--
-- TOC entry 5087 (class 0 OID 98687)
-- Dependencies: 226
-- Data for Name: aprovee; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.aprovee (papvcodpro, capvrazsoc, capvnitpro, capvtelpro, capvestpro, capvdirpro, fapvcodper) FROM stdin;
\.


--
-- TOC entry 5088 (class 0 OID 98693)
-- Dependencies: 227
-- Data for Name: arepart; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.arepart (parpcodrep, carpestrep, carpestope, carptipveh, farpcodper) FROM stdin;
\.


--
-- TOC entry 5089 (class 0 OID 98697)
-- Dependencies: 228
-- Data for Name: aususis; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.aususis (pauscodusu, causestusu, causnomlog, causpasswo, causactpas, causrolusu, fauscodper) FROM stdin;
aususis-0000000001	t	LUIS	$2b$10$OctdB6An8HudOFUSA1qmNOxQK1vmwoFd.6bxUxjDWZkIIbdAVJUP2	f	ADMINISTRADOR	aperson-0000000001
aususis-00000000004	t	LUCAS	$2b$10$en6wbttsRSsZjaK6Qec0VesV.wqcRikb59ivkDZhatNt8XHBaSfV.	f	COCINERO	aperson-00000000003
aususis-00000000006	t	MARCELO	$2b$10$qVGeG/kgPCes9goTpX4tCePsbyKXqRCGFer1p5m3u3RjaIv1YNIu2	f	COCINERO	aperson-00000000004
aususis-00000000007	t	EDUARDO	$2b$10$qxWIAfUivah5B.lIisptGOCRLRt0LLzSWRryTuKoQRM.t8c8FVLFy	f	BARTENDER	aperson-00000000006
aususis-00000000003	t	DANILO	$2b$10$3xcUHWZnTMcyXRCzJ.u9MeGRGlYQq6/udLRiKzk3eYevCXjL6DIvW	f	MESERO	aperson-00000000002
aususis-00000000005	t	ELIAS	$2b$10$GHePeMgk.rUQVd.wrXtI..eGk5FXYH3bEe9Bvw2Lqccx7nCvAY/My	f	BARTENDER	aperson-00000000005
aususis-00000000002	t	DAVID	$2b$10$wuE4fiYGKCiAFLKarYIHfOaYzzWLwkUFJ3JDC2/2hgk/GmyESWWnG	f	MESERO	aperson-00000000007
\.


--
-- TOC entry 5090 (class 0 OID 98703)
-- Dependencies: 229
-- Data for Name: xnumcor; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.xnumcor (pxnctipcor, cxncnumcor) FROM stdin;
aususis	7
acatpro	2
aproduc	2
aperson	8
amesloc	11
apedpro	18
adetped	29
\.


--
-- TOC entry 4902 (class 2606 OID 98707)
-- Name: acatpro acatpro_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.acatpro
    ADD CONSTRAINT acatpro_pkey PRIMARY KEY (pacpcodcat);


--
-- TOC entry 4904 (class 2606 OID 98709)
-- Name: aclient aclient_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.aclient
    ADD CONSTRAINT aclient_pkey PRIMARY KEY (pacecodcli);


--
-- TOC entry 4906 (class 2606 OID 98711)
-- Name: adetped adetped_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.adetped
    ADD CONSTRAINT adetped_pkey PRIMARY KEY (padpcoddet);


--
-- TOC entry 4908 (class 2606 OID 98713)
-- Name: amesloc amesloc_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.amesloc
    ADD CONSTRAINT amesloc_pkey PRIMARY KEY (pamlcodmes);


--
-- TOC entry 4910 (class 2606 OID 98715)
-- Name: apedpro apedpro_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.apedpro
    ADD CONSTRAINT apedpro_pkey PRIMARY KEY (pappcodped);


--
-- TOC entry 4912 (class 2606 OID 98717)
-- Name: aperson aperson_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.aperson
    ADD CONSTRAINT aperson_pkey PRIMARY KEY (papscodper);


--
-- TOC entry 4916 (class 2606 OID 98719)
-- Name: aprovee aprovee_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.aprovee
    ADD CONSTRAINT aprovee_pkey PRIMARY KEY (papvcodpro);


--
-- TOC entry 4918 (class 2606 OID 98721)
-- Name: arepart arepart_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.arepart
    ADD CONSTRAINT arepart_pkey PRIMARY KEY (parpcodrep);


--
-- TOC entry 4914 (class 2606 OID 98723)
-- Name: aproduc pk_producto; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.aproduc
    ADD CONSTRAINT pk_producto PRIMARY KEY (papdcodpro);


--
-- TOC entry 4920 (class 2606 OID 98725)
-- Name: aususis pk_table2; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.aususis
    ADD CONSTRAINT pk_table2 PRIMARY KEY (pauscodusu);


--
-- TOC entry 4921 (class 2606 OID 98726)
-- Name: aclient aclient_facecodper_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.aclient
    ADD CONSTRAINT aclient_facecodper_fkey FOREIGN KEY (facecodper) REFERENCES public.aperson(papscodper);


--
-- TOC entry 4922 (class 2606 OID 98731)
-- Name: adetped adetped_fadpcodpro_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.adetped
    ADD CONSTRAINT adetped_fadpcodpro_fkey FOREIGN KEY (fadpcodpro) REFERENCES public.aproduc(papdcodpro);


--
-- TOC entry 4923 (class 2606 OID 98736)
-- Name: apedpro apedpro_fappcodbar_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.apedpro
    ADD CONSTRAINT apedpro_fappcodbar_fkey FOREIGN KEY (fappcodbar) REFERENCES public.aususis(pauscodusu);


--
-- TOC entry 4924 (class 2606 OID 98741)
-- Name: apedpro apedpro_fappcodcaj_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.apedpro
    ADD CONSTRAINT apedpro_fappcodcaj_fkey FOREIGN KEY (fappcodcaj) REFERENCES public.aususis(pauscodusu);


--
-- TOC entry 4925 (class 2606 OID 98746)
-- Name: apedpro apedpro_fappcodcli_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.apedpro
    ADD CONSTRAINT apedpro_fappcodcli_fkey FOREIGN KEY (fappcodcli) REFERENCES public.aclient(pacecodcli);


--
-- TOC entry 4926 (class 2606 OID 98751)
-- Name: apedpro apedpro_fappcodcoc_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.apedpro
    ADD CONSTRAINT apedpro_fappcodcoc_fkey FOREIGN KEY (fappcodcoc) REFERENCES public.aususis(pauscodusu);


--
-- TOC entry 4927 (class 2606 OID 98756)
-- Name: apedpro apedpro_fappcodmes_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.apedpro
    ADD CONSTRAINT apedpro_fappcodmes_fkey FOREIGN KEY (fappcodmes) REFERENCES public.amesloc(pamlcodmes);


--
-- TOC entry 4928 (class 2606 OID 98761)
-- Name: apedpro apedpro_fappcodrep_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.apedpro
    ADD CONSTRAINT apedpro_fappcodrep_fkey FOREIGN KEY (fappcodrep) REFERENCES public.arepart(parpcodrep);


--
-- TOC entry 4929 (class 2606 OID 98766)
-- Name: apedpro apedpro_fappcodusu_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.apedpro
    ADD CONSTRAINT apedpro_fappcodusu_fkey FOREIGN KEY (fappcodusu) REFERENCES public.aususis(pauscodusu);


--
-- TOC entry 4930 (class 2606 OID 98771)
-- Name: aprovee aprovee_fapvcodper_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.aprovee
    ADD CONSTRAINT aprovee_fapvcodper_fkey FOREIGN KEY (fapvcodper) REFERENCES public.aperson(papscodper);


--
-- TOC entry 4931 (class 2606 OID 98776)
-- Name: arepart arepart_parpcodper_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.arepart
    ADD CONSTRAINT arepart_parpcodper_fkey FOREIGN KEY (farpcodper) REFERENCES public.aperson(papscodper);


--
-- TOC entry 4932 (class 2606 OID 98781)
-- Name: aususis fk_usuario_persona; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.aususis
    ADD CONSTRAINT fk_usuario_persona FOREIGN KEY (fauscodper) REFERENCES public.aperson(papscodper);


-- Completed on 2026-11-19 14:21:37

--
-- PostgreSQL database dump complete
--

\unrestrict FkWP8HexjDV1OVVQoeeLlaVwsfIY069i1m7MJ8lfgcJYfqav9YuwXVIXUhjs41T

