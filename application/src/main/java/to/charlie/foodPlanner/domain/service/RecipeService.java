package to.charlie.foodPlanner.domain.service;

import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.modelmapper.ModelMapper;
import org.springframework.data.domain.Page;
import org.springframework.stereotype.Service;
import to.charlie.foodPlanner.domain.exception.BadRequestException;
import to.charlie.foodPlanner.domain.exception.ResourceNotFoundException;
import to.charlie.foodPlanner.domain.extraction.recipe.manualjson.ManualJsonExtractor;
import to.charlie.foodPlanner.domain.model.dto.extraction.ExtractedRecipeDto;
import to.charlie.foodPlanner.domain.model.entity.recipe.RecipeEntity;
import to.charlie.foodPlanner.domain.model.exception.DuplicateRecipeException;
import to.charlie.foodPlanner.domain.model.exception.RecipeExtractionFailed;
import to.charlie.foodPlanner.domain.model.internal.recipeExtraction.ExtractedRecipe;
import to.charlie.foodPlanner.domain.model.internal.recipeExtraction.ExtractionMethod;
import to.charlie.foodPlanner.domain.service.plan.RecipeYieldParser;
import to.charlie.foodPlanner.infrastructure.dal.dao.RecipeDao;
import tools.jackson.core.JacksonException;

import java.io.IOException;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class RecipeService {

	public static final String USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:149.0) Gecko/20100101 Firefox/149.0";
	public static final String REFERRER = "https://www.google.com";

	private final RecipeDao recipeDao;
	private final RecipeExtractionService recipeExtractionService;
	private final ManualJsonExtractor manualJsonExtractor;
	private final ModelMapper modelMapper;
	private final RecipeYieldParser recipeYieldParser;

	/**
	 * @param extractionMethod when set, the only extractor used - the extraction fails rather than
	 *                         falling back to another method. Null runs the usual chain.
	 */
	public ExtractedRecipeDto extractRecipeFromUrl(final String url, final ExtractionMethod extractionMethod)
					throws IOException, DuplicateRecipeException, RecipeExtractionFailed {

		if (recipeDao.existsByUrl(url)) {
			log.info("Recipe for url {} already exists in database", url);
			return recipeDao.findDtoByUrl(url)
							.orElseThrow(() -> new ResourceNotFoundException("Recipe not found"));
		}

		log.info("Downloading webpage {}", url);

		final Document document;
		try {
			document = Jsoup.connect(url)
							.userAgent(USER_AGENT)
							.referrer(REFERRER)
							.get();
		} catch (final IOException | IllegalArgumentException e) {
			log.error("Error getting page for recipe extraction {}", e.getMessage());
			throw e;
		}

		final ExtractedRecipe recipe;
		try {
			recipe = extractionMethod == null
							? recipeExtractionService.extractRecipe(document, url)
							: recipeExtractionService.extractRecipeUsing(document, url, extractionMethod);
		} catch (final IllegalArgumentException e) {
			log.error("Error extracting recipe {}", e.getMessage());
			throw e;
		}

		if (recipe.getUrl() == null) {
			recipe.setUrl(url);
		}

		return toDraft(recipe);
	}

	/**
	 * Reads a recipe the user wrote as JSON, for review before it is saved. Unlike a
	 * URL, a source that is already stored makes no difference: the JSON may well be an edit of that
	 * recipe, so what it says is what comes back. Saving is where a clash is caught.
	 */
	public ExtractedRecipeDto extractRecipeFromJson(final String json) throws RecipeExtractionFailed {
		final ExtractedRecipe recipe;
		try {
			recipe = manualJsonExtractor.extract(json);
		} catch (final JacksonException e) {
			log.info("Pasted recipe could not be read as JSON: {}", e.getOriginalMessage());
			throw new BadRequestException("Not valid JSON");
		}

		return toDraft(recipe);
	}

	private ExtractedRecipeDto toDraft(final ExtractedRecipe recipe) {
		log.info("extracted recipe with {} ingredients and {} instructions",
						recipe.getExtractedRecipeIngredients().size(),
						recipe.getExtractedRecipeInstructions().size());

		// Parsed here as well as on save, so the plan sheet can offer a meal count from the preview,
		// before the recipe is saved at all. One rule in one place: no extractor sets this itself, or a
		// preview could advertise a number the save would then reject.
		recipe.setServings(recipeYieldParser.parse(recipe.getRecipeYield()));

		return modelMapper.map(recipe, ExtractedRecipeDto.class);
	}

	public Page<ExtractedRecipeDto> getRecipePage(final int page) {
		return recipeDao.findPage(page);
	}

	public Optional<ExtractedRecipeDto> getRecipeById(final UUID id) {
		return recipeDao.findById(id);
	}

	public ExtractedRecipeDto saveRecipe(final ExtractedRecipeDto extractedRecipe) throws DuplicateRecipeException {
		// The UI only offers to save a recipe it has just extracted, but nothing stops the same URL being
		// submitted twice, so fall back to the stored copy rather than inserting a second row.
		if (extractedRecipe.getUrl() != null && recipeDao.existsByUrl(extractedRecipe.getUrl())) {
			// Written by hand, in the form or as JSON, the stored copy is not the same recipe and answering
			// with it would quietly throw the user's work away.
			if (extractedRecipe.getExtractionMethod() == null
							|| ExtractionMethod.MANUAL_JSON.getName().equals(extractedRecipe.getExtractionMethod())) {
				throw new DuplicateRecipeException("A recipe from " + extractedRecipe.getUrl() + " is already saved");
			}

			log.info("Recipe for url {} already exists in database, not saving again", extractedRecipe.getUrl());
			return recipeDao.findDtoByUrl(extractedRecipe.getUrl())
							.orElseThrow(() -> new ResourceNotFoundException("Recipe not found"));
		}

		final ExtractedRecipe recipe = modelMapper.map(extractedRecipe, ExtractedRecipe.class);
		recipe.setServings(recipeYieldParser.parse(recipe.getRecipeYield()));

		final RecipeEntity savedRecipe = recipeDao.save(recipe);

		log.info("Saved recipe with {} ingredients and {} instructions",
						recipe.getExtractedRecipeIngredients().size(),
						recipe.getExtractedRecipeInstructions().size());

		return modelMapper.map(savedRecipe, ExtractedRecipeDto.class);
	}

	public ExtractedRecipeDto updateRecipe(final UUID id, final ExtractedRecipeDto extractedRecipe)
					throws DuplicateRecipeException {
		// Recipes are looked up by URL expecting one answer, so two must never share a source.
		if (extractedRecipe.getUrl() != null
						&& recipeDao.existsByUrlOnAnotherRecipe(extractedRecipe.getUrl(), id)) {
			throw new DuplicateRecipeException("Another recipe from " + extractedRecipe.getUrl() + " is already saved");
		}

		final ExtractedRecipe recipe = modelMapper.map(extractedRecipe, ExtractedRecipe.class);
		recipe.setId(id);
		// Re-parsed rather than trusted: editing Serves in the recipe editor is how a bad parse is
		// corrected, so the number always comes from the text that is being saved.
		recipe.setServings(recipeYieldParser.parse(recipe.getRecipeYield()));

		final RecipeEntity savedRecipe = recipeDao.save(recipe);

		log.info("Update recipe with ID {}", recipe.getId());

		return modelMapper.map(savedRecipe, ExtractedRecipeDto.class);
	}

	@Transactional
	public void deleteRecipeById(final UUID id) {
		recipeDao.delete(id);
	}
}
