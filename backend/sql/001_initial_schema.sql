BEGIN;

CREATE TABLE alembic_version (
    version_num VARCHAR(32) NOT NULL, 
    CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num)
);

-- Running upgrade  -> 0001_initial_schema

CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE data_sources (
    id SERIAL NOT NULL, 
    source_name VARCHAR(255) NOT NULL, 
    publisher VARCHAR(255) NOT NULL, 
    source_url TEXT NOT NULL, 
    data_description TEXT NOT NULL, 
    statistical_year INTEGER NOT NULL, 
    administrative_version VARCHAR(32) NOT NULL, 
    license VARCHAR(64), 
    file_format VARCHAR(32) NOT NULL, 
    collection_date DATE NOT NULL, 
    data_status VARCHAR(16) NOT NULL, 
    notes TEXT, 
    PRIMARY KEY (id), 
    CONSTRAINT uq_data_sources_name_year UNIQUE (source_name, statistical_year), 
    CONSTRAINT ck_data_sources_status CHECK (data_status IN ('official', 'derived', 'mock'))
);

CREATE TABLE provinces (
    id SERIAL NOT NULL, 
    province_code VARCHAR(2) NOT NULL, 
    province_name VARCHAR(255) NOT NULL, 
    province_name_en VARCHAR(255) NOT NULL, 
    unit_type VARCHAR(16) NOT NULL, 
    administrative_version VARCHAR(16) NOT NULL, 
    geometry geometry(MULTIPOLYGON,4326) NOT NULL, 
    geometry_source_id INTEGER NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(geometry_source_id) REFERENCES data_sources (id) ON DELETE RESTRICT, 
    CONSTRAINT uq_provinces_province_code UNIQUE (province_code), 
    CONSTRAINT ck_provinces_unit_type CHECK (unit_type IN ('province', 'city'))
);

CREATE INDEX idx_provinces_geometry ON provinces USING gist (geometry);

CREATE TABLE population_statistics (
    id SERIAL NOT NULL, 
    province_code VARCHAR(2) NOT NULL, 
    statistical_year INTEGER NOT NULL, 
    population BIGINT NOT NULL, 
    area_km2 NUMERIC(12, 2) NOT NULL, 
    population_density NUMERIC(12, 2) NOT NULL, 
    source_id INTEGER NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(province_code) REFERENCES provinces (province_code) ON DELETE RESTRICT, 
    FOREIGN KEY(source_id) REFERENCES data_sources (id) ON DELETE RESTRICT, 
    CONSTRAINT uq_population_statistics_key UNIQUE (province_code, statistical_year, source_id), 
    CONSTRAINT ck_population_statistics_population_positive CHECK (population > 0), 
    CONSTRAINT ck_population_statistics_area_positive CHECK (area_km2 > 0)
);

CREATE INDEX ix_population_statistics_statistical_year ON population_statistics (statistical_year);

INSERT INTO alembic_version (version_num) VALUES ('0001_initial_schema') RETURNING alembic_version.version_num;

COMMIT;

