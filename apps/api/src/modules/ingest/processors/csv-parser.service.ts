import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import * as Papa from 'papaparse';

@Injectable()
export class CsvParserService {
  private readonly logger = new Logger(CsvParserService.name);

  /**
   * Parses a CSV buffer into an array of objects.
   * @param buffer The file buffer containing CSV data
   * @returns An array of parsed objects
   */
  async parseCsv<T>(buffer: Buffer): Promise<T[]> {
    return new Promise((resolve, reject) => {
      const csvString = buffer.toString('utf-8');

      Papa.parse(csvString, {
        header: true,
        skipEmptyLines: true,
        transformHeader: (header: string) => {
          // Standardize headers: lowercase, trim spaces, replace spaces with underscores
          return header.toLowerCase().trim().replace(/\s+/g, '_');
        },
        complete: (results) => {
          const rows = results.data as T[];

          if (results.errors.length > 0) {
            const summary = results.errors
              .map((e) => `row ${e.row}: ${e.code} - ${e.message}`)
              .join('; ');

            // Structural parse errors that produced no usable rows are fatal:
            // surface them to the caller instead of silently returning [].
            if (rows.length === 0) {
              reject(
                new BadRequestException(
                  `Failed to parse CSV file: ${summary}`,
                ),
              );
              return;
            }

            this.logger.warn(
              `CSV parsed with ${results.errors.length} row-level error(s): ${summary}`,
            );
          }

          resolve(rows);
        },
        error: (error: any) => {
          reject(new BadRequestException(`Failed to parse CSV file: ${error.message}`));
        },
      });
    });
  }
}
