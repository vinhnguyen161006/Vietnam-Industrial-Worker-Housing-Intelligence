BEGIN;

-- Running upgrade 0002_unaccent_extension -> 0003_communes

ALTER TABLE data_sources ADD COLUMN confidence_level VARCHAR(1);

ALTER TABLE data_sources ADD CONSTRAINT ck_data_sources_confidence_level CHECK (confidence_level IS NULL OR confidence_level IN ('A', 'B', 'C', 'D'));

UPDATE data_sources SET confidence_level = 'A' WHERE source_name LIKE 'Vietnam province boundaries%%';

UPDATE data_sources SET confidence_level = 'B' WHERE source_name LIKE 'General Statistics Office%%';

CREATE TABLE communes (
    id SERIAL NOT NULL, 
    commune_code VARCHAR(5) NOT NULL, 
    province_code VARCHAR(2) NOT NULL, 
    commune_name VARCHAR(255) NOT NULL, 
    commune_name_en VARCHAR(255) NOT NULL, 
    unit_type VARCHAR(16) NOT NULL, 
    administrative_version VARCHAR(16) NOT NULL, 
    geometry geometry(MULTIPOLYGON,4326) NOT NULL, 
    gis_area_km2 NUMERIC(12, 2) NOT NULL, 
    population BIGINT, 
    population_year INTEGER, 
    population_source_id INTEGER, 
    geometry_source_id INTEGER NOT NULL, 
    confidence_level VARCHAR(1), 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(province_code) REFERENCES provinces (province_code) ON DELETE RESTRICT, 
    FOREIGN KEY(population_source_id) REFERENCES data_sources (id) ON DELETE RESTRICT, 
    FOREIGN KEY(geometry_source_id) REFERENCES data_sources (id) ON DELETE RESTRICT, 
    CONSTRAINT uq_communes_commune_code UNIQUE (commune_code), 
    CONSTRAINT ck_communes_unit_type CHECK (unit_type IN ('commune', 'ward', 'special_zone')), 
    CONSTRAINT ck_communes_confidence_level CHECK (confidence_level IS NULL OR confidence_level IN ('A', 'B', 'C', 'D')), 
    CONSTRAINT ck_communes_population_positive CHECK (population IS NULL OR population > 0)
);

CREATE INDEX idx_communes_geometry ON communes USING gist (geometry);

CREATE INDEX ix_communes_province_code ON communes (province_code);

CREATE TABLE administrative_history (
    id SERIAL NOT NULL, 
    level VARCHAR(16) NOT NULL, 
    code VARCHAR(5) NOT NULL, 
    from_version VARCHAR(16) NOT NULL, 
    to_version VARCHAR(16) NOT NULL, 
    change_type VARCHAR(32) NOT NULL, 
    old_value VARCHAR(255), 
    new_value VARCHAR(255), 
    source_id INTEGER NOT NULL, 
    notes TEXT, 
    PRIMARY KEY (id), 
    FOREIGN KEY(source_id) REFERENCES data_sources (id) ON DELETE RESTRICT, 
    CONSTRAINT uq_administrative_history_change UNIQUE (level, code, from_version, to_version), 
    CONSTRAINT ck_administrative_history_level CHECK (level IN ('province', 'commune'))
);

CREATE TABLE data_quality (
    id SERIAL NOT NULL, 
    check_name VARCHAR(64) NOT NULL, 
    scope VARCHAR(32) NOT NULL, 
    status VARCHAR(8) NOT NULL, 
    observed NUMERIC(16, 4), 
    expected NUMERIC(16, 4), 
    threshold NUMERIC(8, 4), 
    message TEXT NOT NULL, 
    run_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (id), 
    CONSTRAINT uq_data_quality_check_scope UNIQUE (check_name, scope), 
    CONSTRAINT ck_data_quality_status CHECK (status IN ('pass', 'warn', 'fail'))
);

UPDATE alembic_version SET version_num='0003_communes' WHERE alembic_version.version_num = '0002_unaccent_extension';

COMMIT;

